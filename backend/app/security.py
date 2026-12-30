"""Password hashing and token primitives. No database or HTTP code here."""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.config import get_settings
from app.models.user import UserRole

JWT_ALGORITHM = "HS256"

_hasher = PasswordHasher()
# Checked when no account exists, so response time does not reveal which emails are registered.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(32))


class InvalidToken(Exception):
    """The access token is malformed, expired or not signed by us."""


@dataclass(frozen=True)
class AccessClaims:
    user_id: int
    role: UserRole


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


def needs_rehash(password_hash: str) -> bool:
    """True when a stored hash uses older Argon2 parameters."""
    return _hasher.check_needs_rehash(password_hash)


def create_access_token(user_id: int, role: UserRole) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role.value,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_ttl_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret_key.get_secret_value(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> AccessClaims:
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret_key.get_secret_value(),
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "role", "iat", "exp"]},
        )
        return AccessClaims(user_id=int(payload["sub"]), role=UserRole(payload["role"]))
    except (jwt.InvalidTokenError, ValueError) as error:
        raise InvalidToken from error


def generate_token() -> str:
    """Random value for refresh, verification and reset links."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """SHA-256 is enough here because the token is long and random."""
    return hashlib.sha256(token.encode()).hexdigest()