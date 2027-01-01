"""Settings for the signed-in user: profile and security."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field, SecretStr, StringConstraints
from sqlalchemy.orm import Session

from app import security
from app.database import get_db
from app.dependencies import CurrentUser
from app.routes.auth import REFRESH_COOKIE, Limiter, Service, _cookie_options
from app.schemas.auth import Name, PasswordPair

router = APIRouter(prefix="/account", tags=["account"])

Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9 ]{7,19}$")]


class ProfileUpdate(BaseModel):
    name: Name
    phone: Phone | None = None


class Profile(ProfileUpdate):
    model_config = ConfigDict(from_attributes=True)

    email: str


class PasswordChange(PasswordPair):
    current_password: Annotated[SecretStr, Field(max_length=128)]


@router.get("")
def read_profile(user: CurrentUser) -> Profile:
    return Profile.model_validate(user)


@router.put("")
def update_profile(
    data: ProfileUpdate, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Profile:
    user.name = data.name
    user.phone = data.phone
    db.commit()
    return Profile.model_validate(user)


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    data: PasswordChange,
    user: CurrentUser,
    service: Service,
    limiter: Limiter,
    db: Annotated[Session, Depends(get_db)],
    response: Response,
) -> None:
    # Limited too, so a stolen session cannot be used to guess the password.
    key = f"password|{user.id}"
    if not limiter.allow(key):
        raise HTTPException(429, "Too many attempts. Try again later.")
    current = data.current_password.get_secret_value()
    if not security.verify_password(current, user.password_hash):
        # Not 401: the session is valid, only the typed password is wrong.
        raise HTTPException(400, "Your current password is incorrect.")
    limiter.reset(key)
    user.password_hash = security.hash_password(data.password.get_secret_value())
    db.commit()
    service.logout_all(user.id)
    response.delete_cookie(REFRESH_COOKIE, **_cookie_options())


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
def logout_all(user: CurrentUser, service: Service, response: Response) -> None:
    service.logout_all(user.id)
    response.delete_cookie(REFRESH_COOKIE, **_cookie_options())