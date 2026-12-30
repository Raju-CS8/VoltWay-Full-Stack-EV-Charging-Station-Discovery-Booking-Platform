"""End-to-end tests of the authentication API against a real PostgreSQL database."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import update

from app.database import get_session_factory
from app.models.token import Token

AUTH = "/api/v1/auth"
EMAIL = "driver@example.com"
PASSWORD = "TestPass123"
NEW_PASSWORD = "ChangedPass456"


def signup(client, **overrides):
    body = {
        "name": "Test Driver",
        "email": EMAIL,
        "password": PASSWORD,
        "confirm_password": PASSWORD,
        "role": "DRIVER",
        "accept_terms": True,
    }
    return client.post(f"{AUTH}/signup", json=body | overrides)


def login(client, email=EMAIL, password=PASSWORD):
    return client.post(f"{AUTH}/login", json={"email": email, "password": password})


def create_verified_user(client, mailer):
    signup(client)
    client.post(f"{AUTH}/verify", json={"token": mailer.verification[EMAIL]})


def reset_password(client, token):
    body = {"token": token, "password": NEW_PASSWORD, "confirm_password": NEW_PASSWORD}
    return client.post(f"{AUTH}/reset", json=body)


def refresh_with(client, token):
    client.cookies.clear()
    return client.post(f"{AUTH}/refresh", headers={"Cookie": f"refresh_token={token}"})


def test_signup_verify_login(client, mailer):
    assert signup(client).status_code == 201
    verified = client.post(f"{AUTH}/verify", json={"token": mailer.verification[EMAIL]})
    assert verified.status_code == 200

    response = login(client)

    assert response.status_code == 200
    assert response.json()["user"]["role"] == "DRIVER"
    assert "httponly" in response.headers["set-cookie"].lower()


def test_login_requires_verified_email(client):
    signup(client)

    response = login(client)

    assert response.status_code == 403
    assert response.json()["code"] == "EMAIL_NOT_VERIFIED"


def test_duplicate_email_is_rejected_ignoring_case(client):
    signup(client)

    response = signup(client, email=EMAIL.upper())

    assert response.status_code == 409
    assert response.json()["code"] == "EMAIL_TAKEN"


def test_admin_role_cannot_be_chosen(client):
    response = signup(client, role="ADMIN")

    assert response.status_code == 422
    assert "role" in response.json()["fields"]


def test_wrong_password_and_unknown_email_look_the_same(client, mailer):
    create_verified_user(client, mailer)

    wrong_password = login(client, password="WrongPass999")
    unknown_email = login(client, email="nobody@example.com")

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_verification_link_works_once(client, mailer):
    signup(client)
    body = {"token": mailer.verification[EMAIL]}

    assert client.post(f"{AUTH}/verify", json=body).status_code == 200
    assert client.post(f"{AUTH}/verify", json=body).status_code == 400


def test_refresh_rotates_and_reuse_ends_all_sessions(client, mailer):
    create_verified_user(client, mailer)
    old_token = login(client).cookies["refresh_token"]
    rotated = refresh_with(client, old_token)
    assert rotated.status_code == 200
    new_token = rotated.cookies["refresh_token"]

    assert refresh_with(client, old_token).status_code == 401
    assert refresh_with(client, new_token).status_code == 401


def test_logout_ends_the_session(client, mailer):
    create_verified_user(client, mailer)
    token = login(client).cookies["refresh_token"]

    assert client.post(f"{AUTH}/logout").status_code == 204
    assert refresh_with(client, token).status_code == 401


def test_password_reset_works_once_and_ends_sessions(client, mailer):
    create_verified_user(client, mailer)
    session_token = login(client).cookies["refresh_token"]
    client.post(f"{AUTH}/forgot", json={"email": EMAIL})
    link_token = mailer.password_reset[EMAIL]

    assert reset_password(client, link_token).status_code == 200
    assert reset_password(client, link_token).status_code == 400
    assert refresh_with(client, session_token).status_code == 401
    assert login(client).status_code == 401
    assert login(client, password=NEW_PASSWORD).status_code == 200


def test_expired_reset_link_is_rejected(client, mailer):
    create_verified_user(client, mailer)
    client.post(f"{AUTH}/forgot", json={"email": EMAIL})
    with get_session_factory()() as session:
        past = datetime.now(timezone.utc) - timedelta(minutes=1)
        session.execute(update(Token).values(expires_at=past))
        session.commit()

    response = reset_password(client, mailer.password_reset[EMAIL])

    assert response.status_code == 400


def test_forgot_password_does_not_reveal_accounts(client, mailer):
    create_verified_user(client, mailer)

    known = client.post(f"{AUTH}/forgot", json={"email": EMAIL})
    unknown = client.post(f"{AUTH}/forgot", json={"email": "nobody@example.com"})

    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert "nobody@example.com" not in mailer.password_reset