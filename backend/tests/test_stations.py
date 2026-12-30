"""Station rules: approval, ownership and chargers."""

from sqlalchemy import func, select, update
from test_auth import login, signup

from app.database import get_session_factory
from app.models.audit_log import AuditLog
from app.models.user import User, UserRole

OWNER_STATIONS = "/api/v1/owner/stations"
STATION = {
    "name": "Test Station",
    "address": "1 Test Road",
    "latitude": 12.97,
    "longitude": 77.59,
    "opens_at": "06:00",
    "closes_at": "22:00",
}
CHARGER = {
    "label": "Charger 1",
    "connector": "CCS2",
    "power_kw": 50,
    "price_paise_per_kwh": 1800,
}


def headers_for(client, mailer, email, role):
    # Admins cannot sign up, so that role is set directly in the database.
    signup_role = "DRIVER" if role is UserRole.ADMIN else role.value
    signup(client, email=email, role=signup_role)
    client.post("/api/v1/auth/verify", json={"token": mailer.verification[email]})
    with get_session_factory()() as session:
        session.execute(update(User).where(User.email == email).values(role=role))
        session.commit()
    token = login(client, email=email).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def create_station(client, owner):
    response = client.post(OWNER_STATIONS, json=STATION, headers=owner)
    assert response.status_code == 201
    assert response.json()["approval"] == "PENDING"
    return response.json()["id"]


def admin_post(client, admin, station_id, action, body=None):
    url = f"/api/v1/admin/stations/{station_id}/{action}"
    return client.post(url, json=body, headers=admin)


def test_station_is_public_only_after_approval(client, mailer):
    owner = headers_for(client, mailer, "owner@example.com", UserRole.OWNER)
    admin = headers_for(client, mailer, "admin@example.com", UserRole.ADMIN)
    station_id = create_station(client, owner)
    public_url = f"/api/v1/stations/{station_id}"
    client.post(f"{OWNER_STATIONS}/{station_id}/chargers", json=CHARGER, headers=owner)

    assert client.get(public_url).status_code == 404
    assert admin_post(client, owner, station_id, "approve").status_code == 403
    assert admin_post(client, admin, station_id, "approve").status_code == 200

    visible = client.get(public_url)
    assert visible.status_code == 200
    assert visible.json()["chargers"][0]["status"] == "OFFLINE"
    assert admin_post(client, admin, station_id, "approve").status_code == 409
    with get_session_factory()() as session:
        assert session.scalar(select(func.count()).select_from(AuditLog)) == 1


def test_owner_cannot_change_another_owners_station(client, mailer):
    owner = headers_for(client, mailer, "owner@example.com", UserRole.OWNER)
    other = headers_for(client, mailer, "other@example.com", UserRole.OWNER)
    station_id = create_station(client, owner)

    response = client.put(f"{OWNER_STATIONS}/{station_id}", json=STATION, headers=other)

    assert response.status_code == 404


def test_only_moving_a_station_needs_new_approval(client, mailer):
    owner = headers_for(client, mailer, "owner@example.com", UserRole.OWNER)
    admin = headers_for(client, mailer, "admin@example.com", UserRole.ADMIN)
    station_id = create_station(client, owner)
    admin_post(client, admin, station_id, "approve")
    url = f"{OWNER_STATIONS}/{station_id}"

    renamed = client.put(url, json=STATION | {"name": "New Name"}, headers=owner)
    moved = client.put(url, json=STATION | {"latitude": 13.0}, headers=owner)

    assert renamed.json()["approval"] == "APPROVED"
    assert moved.json()["approval"] == "PENDING"


def test_rejected_station_can_be_resubmitted(client, mailer):
    owner = headers_for(client, mailer, "owner@example.com", UserRole.OWNER)
    admin = headers_for(client, mailer, "admin@example.com", UserRole.ADMIN)
    station_id = create_station(client, owner)

    assert admin_post(client, admin, station_id, "reject", {}).status_code == 422
    rejected = admin_post(client, admin, station_id, "reject", {"reason": "Wrong pin"})
    assert rejected.json()["rejection_reason"] == "Wrong pin"

    resubmitted = client.put(
        f"{OWNER_STATIONS}/{station_id}", json=STATION, headers=owner
    )
    assert resubmitted.json()["approval"] == "PENDING"
    assert resubmitted.json()["rejection_reason"] is None


def test_charger_label_is_unique_within_a_station(client, mailer):
    owner = headers_for(client, mailer, "owner@example.com", UserRole.OWNER)
    url = f"{OWNER_STATIONS}/{create_station(client, owner)}/chargers"

    assert client.post(url, json=CHARGER, headers=owner).status_code == 201
    assert client.post(url, json=CHARGER, headers=owner).status_code == 409