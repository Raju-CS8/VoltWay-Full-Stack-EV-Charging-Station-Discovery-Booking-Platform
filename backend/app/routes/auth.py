"""HTTP layer for authentication. Rules live in the services."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.schemas.auth import (
    AccessTokenResponse,
    EmailRequest,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    SignupRequest,
    TokenRequest,
    UserResponse,
)
from app.services.auth_service import AuthService, AuthSession, SessionExpired
from app.services.login_limiter import LoginLimiter
from app.services.mailer import Mailer, get_mailer

API_PREFIX = "/api/v1"
REFRESH_COOKIE = "refresh_token"
# The browser sends the cookie only to the auth endpoints.
COOKIE_PATH = f"{API_PREFIX}/auth"

router = APIRouter(prefix="/auth", tags=["auth"])


def get_auth_service(
    db: Annotated[Session, Depends(get_db)],
    mailer: Annotated[Mailer, Depends(get_mailer)],
) -> AuthService:
    return AuthService(db, mailer)


def get_login_limiter(db: Annotated[Session, Depends(get_db)]) -> LoginLimiter:
    settings = get_settings()
    return LoginLimiter(
        db,
        settings.login_max_attempts,
        timedelta(minutes=settings.login_window_minutes),
    )


Service = Annotated[AuthService, Depends(get_auth_service)]
Limiter = Annotated[LoginLimiter, Depends(get_login_limiter)]
RefreshToken = Annotated[str | None, Cookie(alias=REFRESH_COOKIE)]


def _cookie_options() -> dict:
    return {
        "path": COOKIE_PATH,
        "httponly": True,
        "secure": get_settings().cookie_secure,
        "samesite": "strict",
    }


def _token_response(response: Response, session: AuthSession) -> AccessTokenResponse:
    response.set_cookie(
        REFRESH_COOKIE,
        session.refresh_token,
        max_age=get_settings().refresh_token_ttl_days * 24 * 60 * 60,
        **_cookie_options(),
    )
    response.headers["Cache-Control"] = "no-store"
    return AccessTokenResponse(
        access_token=session.access_token,
        user=UserResponse.model_validate(session.user),
    )


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(data: SignupRequest, service: Service) -> MessageResponse:
    service.signup(data)
    return MessageResponse(message="Check your email to verify your account.")


@router.post("/verify")
def verify(data: TokenRequest, service: Service) -> MessageResponse:
    service.verify_email(data.token)
    return MessageResponse(message="Email verified. You can log in.")


@router.post("/login")
def login(
    data: LoginRequest,
    request: Request,
    response: Response,
    service: Service,
    limiter: Limiter,
) -> AccessTokenResponse:
    # Keyed on address and email, so one attacker cannot lock the owner out everywhere.
    client_host = request.client.host if request.client else "unknown"
    key = f"login|{client_host}|{data.email.lower()}"
    if not limiter.allow(key):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many login attempts. Try again later.",
        )
    session = service.login(data)
    limiter.reset(key)
    return _token_response(response, session)


@router.post("/refresh")
def refresh(
    response: Response, service: Service, token: RefreshToken = None
) -> AccessTokenResponse:
    if token is None:
        raise SessionExpired
    return _token_response(response, service.refresh(token))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response, service: Service, token: RefreshToken = None) -> None:
    if token:
        service.logout(token)
    response.delete_cookie(REFRESH_COOKIE, **_cookie_options())


@router.post("/forgot")
def forgot(data: EmailRequest, service: Service) -> MessageResponse:
    service.forgot_password(data.email)
    return MessageResponse(message="If that account exists, a reset link has been sent.")


@router.post("/reset")
def reset(data: ResetPasswordRequest, service: Service) -> MessageResponse:
    service.reset_password(data.token, data.password.get_secret_value())
    return MessageResponse(message="Password changed. Log in with your new password.")