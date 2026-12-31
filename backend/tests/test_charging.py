"""Charging sessions: billing, repeated readings, access and faults."""

from sqlalchemy import func, select
from test_bookings import BOOKINGS, booking_starting, charger_id, make_user  # noqa: F401

from app.config import get_settings
from app.database import get_session_factory
from app.models.charging import MeterReading


def device(client, charger, path, body, key=None):
    key = key or get_settings().device_key.get_secret_value()
    url = f"/api/v1/device/chargers/{charger}/{path}"
    return client.post(url, json=body, headers={"X-Device-Key": key})


def checked_in(client, charger):
    driver_id, driver = make_user(1)
    booking_id = booking_starting(driver_id, charger, minutes_ago=1)
    client.post(f"{BOOKINGS}/{booking_id}/check-in", headers=driver)
    return booking_id, driver


def send(client, charger, sequence, energy_wh):
    body = {"sequence": sequence, "energy_wh": energy_wh}
    return device(client, charger, "readings", body)


def test_bill_ignores_duplicate_and_late_readings(client, charger_id):
    booking_id, driver = checked_in(client, charger_id)

    send(client, charger_id, 2, 12400)
    send(client, charger_id, 2, 12400)
    send(client, charger_id, 1, 5000)
    stopped = client.post(f"/api/v1/sessions/{booking_id}/stop", headers=driver)

    assert stopped.json()["energy_wh"] == 12400
    assert stopped.json()["cost_paise"] == 22320
    assert stopped.json()["status"] == "COMPLETED"
    with get_session_factory()() as session:
        assert session.scalar(select(func.count()).select_from(MeterReading)) == 2
    assert send(client, charger_id, 3, 20000).json() == {"accepted": False}


def test_session_is_private(client, charger_id):
    booking_id, _ = checked_in(client, charger_id)
    _, other = make_user(2)
    url = f"/api/v1/sessions/{booking_id}"

    assert client.get(url, headers=other).status_code == 404
    assert client.post(f"{url}/stop", headers=other).status_code == 404


def test_wrong_device_key_is_refused(client, charger_id):
    body = {"status": "FREE"}

    response = device(client, charger_id, "heartbeat", body, key="x" * 64)

    assert response.status_code == 401


def test_fault_fails_the_session_and_keeps_recorded_energy(client, charger_id):
    booking_id, driver = checked_in(client, charger_id)
    send(client, charger_id, 1, 1000)

    device(client, charger_id, "heartbeat", {"status": "FAULTY"})

    session = client.get(f"/api/v1/sessions/{booking_id}", headers=driver).json()
    assert session["status"] == "FAILED"
    assert session["cost_paise"] == 1800