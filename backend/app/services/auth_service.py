"""Account rules: signup, verification, sessions and password recovery."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import security
from app.config import get_settings
from app.models.token import TokenType
from app.models.user import User
from app.repositories.token_repository import TokenRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, SignupRequest
from app.services.mailer import Mailer

EMAIL_UNIQUE_CONSTRAINT = "uq_users_email_lower"


class AuthError(Exception):
    """Base class. The API layer maps each subclass to an HTTP response."""

    code: str
    message: str


class EmailTaken(AuthError):
    code = "EMAIL_TAKEN"
    message = "An account with this email already exists."


class InvalidCredentials(AuthError):
    code = "INVALID_CREDENTIALS"
    message = "Email or password is incorrect."


class EmailNotVerified(AuthError):
    code = "EMAIL_NOT_VERIFIED"
    message = "Verify your email before logging in."


class AccountSuspended(AuthError):
    code = "ACCOUNT_SUSPENDED"
    message = "This account is suspended."


class InvalidLink(AuthError):
    code = "INVALID_LINK"
    message = "This link is invalid or has expired."


class SessionExpired(AuthError):
    code = "SESSION_EXPIRED"
    message = "Please log in again."


@dataclass(frozen=True)
class AuthSession:
    user: User
    access_token: str
    refresh_token: str


class AuthService:
    def __init__(self, session: Session, mailer: Mailer) -> None:
        self._session = session
        self._users = UserRepository(session)
        self._tokens = TokenRepository(session)
        self._mailer = mailer

    def signup(self, data: SignupRequest) -> None:
        user = User(
            name=data.name,
            email=data.email,
            password_hash=security.hash_password(data.password.get_secret_value()),
            role=data.role,
            terms_accepted_at=datetime.now(timezone.utc),
        )
        try:
            self._users.add(user)
        except IntegrityError as error:
            self._session.rollback()
            # Only the email index means "taken"; anything else is a real fault.
            if error.orig.diag.constraint_name == EMAIL_UNIQUE_CONSTRAINT:
                raise EmailTaken from error
            raise

        token = self._issue_token(
            user.id,
            TokenType.VERIFY_EMAIL,
            timedelta(hours=get_settings().verify_token_ttl_hours),
        )
        self._session.commit()
        self._mailer.send_verification(user.email, token)

    def verify_email(self, token: str) -> None:
        user = self._redeem(token, TokenType.VERIFY_EMAIL)
        user.verified = True
        self._session.commit()

    def login(self, data: LoginRequest) -> AuthSession:
        user = self._users.get_by_email(data.email)
        password = data.password.get_secret_value()
        if not security.verify_password(password, user.password_hash if user else None):
            raise InvalidCredentials
        # Account state is revealed only to someone who knows the password.
        self._ensure_active(user)
        if not user.verified:
            raise EmailNotVerified
        if security.needs_rehash(user.password_hash):
            user.password_hash = security.hash_password(password)
        return self._start_session(user)

    def refresh(self, refresh_token: str) -> AuthSession:
        """Rotate the refresh token: each one works exactly once."""
        token_hash = security.hash_token(refresh_token)
        user_id = self._tokens.consume(token_hash, TokenType.REFRESH)
        if user_id is None:
            self._revoke_if_reused(token_hash)
            raise SessionExpired
        user = self._users.get_by_id(user_id)
        self._ensure_active(user)
        return self._start_session(user)

    def logout(self, refresh_token: str) -> None:
        self._tokens.consume(security.hash_token(refresh_token), TokenType.REFRESH)
        self._session.commit()

    def logout_all(self, user_id: int) -> None:
        self._tokens.revoke_all(user_id, TokenType.REFRESH)
        self._session.commit()

    def forgot_password(self, email: str) -> None:
        """Behaves the same to the caller whether or not the account exists."""
        user = self._users.get_by_email(email)
        if user is None or user.suspended:
            return
        self._tokens.revoke_all(user.id, TokenType.RESET_PASSWORD)
        token = self._issue_token(
            user.id,
            TokenType.RESET_PASSWORD,
            timedelta(minutes=get_settings().reset_token_ttl_minutes),
        )
        self._session.commit()
        self._mailer.send_password_reset(user.email, token)

    def reset_password(self, token: str, new_password: str) -> None:
        user = self._redeem(token, TokenType.RESET_PASSWORD)
        user.password_hash = security.hash_password(new_password)
        user.verified = True  # the reset link proves the email is theirs
        self._tokens.revoke_all(user.id, TokenType.REFRESH)
        self._session.commit()

    def _issue_token(self, user_id: int, token_type: TokenType, ttl: timedelta) -> str:
        raw_token = security.generate_token()
        self._tokens.add(
            user_id,
            token_type,
            security.hash_token(raw_token),
            datetime.now(timezone.utc) + ttl,
        )
        return raw_token

    def _redeem(self, raw_token: str, token_type: TokenType) -> User:
        user_id = self._tokens.consume(security.hash_token(raw_token), token_type)
        if user_id is None:
            raise InvalidLink
        return self._users.get_by_id(user_id)

    def _start_session(self, user: User) -> AuthSession:
        refresh_token = self._issue_token(
            user.id,
            TokenType.REFRESH,
            timedelta(days=get_settings().refresh_token_ttl_days),
        )
        self._session.commit()
        access_token = security.create_access_token(user.id, user.role)
        return AuthSession(user, access_token, refresh_token)

    def _revoke_if_reused(self, token_hash: str) -> None:
        """A used token presented again may be stolen, so end every session."""
        token = self._tokens.get_by_hash(token_hash, TokenType.REFRESH)
        if token and token.used_at:
            self._tokens.revoke_all(token.user_id, TokenType.REFRESH)
            self._session.commit()

    @staticmethod
    def _ensure_active(user: User) -> None:
        if user.suspended:
            raise AccountSuspended