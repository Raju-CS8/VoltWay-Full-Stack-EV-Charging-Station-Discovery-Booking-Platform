"""Booking rules, including concurrent requests for one slot."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta, timezone

import pytest

from app import security
from app.config import get_settings
from app.database import get_session_factory
from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger, ConnectorType
from app.models.station import Station, StationApproval
from app.models.user import User, UserRole

BOOKINGS = "/api/v1/bookings"


def save(row):
    with get_session_factory()() as session:
        session.add(row)
        session.commit()
        return row.id


def make_user(number, role=UserRole.DRIVER):
    """Inserted directly, so twenty drivers do not need twenty signups."""
    user_id = save(
        User(
            name=f"User {number}",
            email=f"user{number}@example.com",
            password_hash="not-used",
            role=role,
            verified=True,
            terms_accepted_at=datetime.now(timezone.utc),
        )
    )
    token = security.create_access_token(user_id, role)
    return user_id, {"Authorization": f"Bearer {token}"}


@pytest.fixture
def charger_id():
    owner_id, _ = make_user(1000, UserRole.OWNER)
    station_id = save(
        Station(
            owner_id=owner_id,
            name="Test Station",
            address="1 Test Road",
            latitude=12.97,
            longitude=77.59,
            opens_at=time(0),
            closes_at=time(0),
            approval=StationApproval.APPROVED,
        )
    )
    return save(
        Charger(
            station_id=station_id,
            label="Charger 1",
            connector=ConnectorType.CCS2,
            power_kw=50,
            price_paise_per_kwh=1800,
        )
    )


def tomorrow(hour):
    zone = get_settings().station_timezone
    day = datetime.now(zone).date() + timedelta(days=1)
    return datetime.combine(day, time(hour), zone)


def book(client, headers, charger_id, hour=10, key="request-0001"):
    body = {
        "charger_id": charger_id,
        "start_at": tomorrow(hour).isoformat(),
        "slots": 2,
        "idempotency_key": key,
    }
    return client.post(BOOKINGS, json=body, headers=headers)


def booking_starting(driver_id, charger_id, minutes_ago):
    start = datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)
    return save(
        Booking(
            code=f"TEST{minutes_ago:04d}",
            driver_id=driver_id,
            charger_id=charger_id,
            start_at=start,
            end_at=start + timedelta(hours=1),
            price_paise_per_kwh=1800,
            idempotency_key=f"direct-{minutes_ago:04d}",
        )
    )


def test_only_one_of_twenty_drivers_gets_the_slot(client, charger_id):
    drivers = [make_user(n)[1] for n in range(20)]

    with ThreadPoolExecutor(max_workers=20) as pool:
        responses = list(pool.map(lambda h: book(client, h, charger_id), drivers))

    codes = sorted(r.status_code for r in responses)
    assert codes == [201] + [409] * 19
    assert {r.json()["code"] for r in responses if r.status_code == 409} == {
        "SLOT_TAKEN"
    }


def test_same_request_sent_twice_makes_one_booking(client, charger_id):
    _, driver = make_user(1)

    first = book(client, driver, charger_id)
    second = book(client, driver, charger_id)

    assert first.status_code == second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert len(client.get(BOOKINGS, headers=driver).json()) == 1


def test_upcoming_booking_limit(client, charger_id):
    _, driver = make_user(1)
    assert book(client, driver, charger_id, 9, "request-0001").status_code == 201
    assert book(client, driver, charger_id, 11, "request-0002").status_code == 201

    third = book(client, driver, charger_id, 13, "request-0003")

    assert third.status_code == 409
    assert third.json()["code"] == "BOOKING_LIMIT"


def test_cancel_is_owner_only_and_frees_the_slot(client, charger_id):
    _, driver = make_user(1)
    _, other = make_user(2)
    booking_id = book(client, driver, charger_id).json()["id"]
    cancel_url = f"{BOOKINGS}/{booking_id}/cancel"

    assert client.post(cancel_url, headers=other).status_code == 404
    assert client.post(cancel_url, headers=driver).json()["status"] == "CANCELLED"
    assert client.post(cancel_url, headers=driver).status_code == 409
    assert book(client, other, charger_id).status_code == 201


def test_check_in_within_the_window(client, charger_id):
    driver_id, driver = make_user(1)
    booking_id = booking_starting(driver_id, charger_id, minutes_ago=1)

    response = client.post(f"{BOOKINGS}/{booking_id}/check-in", headers=driver)

    assert response.status_code == 200
    assert response.json()["status"] == BookingStatus.ACTIVE.value


def test_missed_booking_expires(client, charger_id):
    driver_id, driver = make_user(1)
    late = get_settings().booking_checkin_window_minutes + 1
    booking_starting(driver_id, charger_id, minutes_ago=late)

    bookings = client.get(BOOKINGS, headers=driver).json()

    assert bookings[0]["status"] == BookingStatus.EXPIRED.value