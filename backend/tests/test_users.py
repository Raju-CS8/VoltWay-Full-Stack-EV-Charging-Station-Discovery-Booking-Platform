"""Tests for the signed-in user endpoint and the request guards."""

import pytest
from fastapi import HTTPException
from sqlalchemy import update
from test_auth import create_verified_user, login

from app.database import get_session_factory
from app.dependencies import require_role
from app.models.user import User, UserRole

ME = "/api/v1/users/me"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def signed_in_token(client, mailer):
    create_verified_user(client, mailer)
    return login(client).json()["access_token"]


def test_me_returns_the_token_owner(client, mailer):
    token = signed_in_token(client, mailer)

    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 200
    assert response.json()["role"] == "DRIVER"
    assert "password_hash" not in response.json()


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer not-a-real-token"}])
def test_me_rejects_missing_or_invalid_token(client, headers):
    assert client.get(ME, headers=headers).status_code == 401


def test_suspension_applies_to_tokens_already_issued(client, mailer):
    token = signed_in_token(client, mailer)
    with get_session_factory()() as session:
        session.execute(update(User).values(suspended=True))
        session.commit()

    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 403
    assert response.json()["code"] == "ACCOUNT_SUSPENDED"


def test_require_role_admits_only_listed_roles():
    admin_only = require_role(UserRole.ADMIN)
    admin = User(role=UserRole.ADMIN)

    assert admin_only(admin) is admin
    with pytest.raises(HTTPException) as refused:
        admin_only(User(role=UserRole.DRIVER))
    assert refused.value.status_code == 403