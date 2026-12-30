"""Endpoints about the signed-in user."""

from fastapi import APIRouter

from app.dependencies import CurrentUser
from app.schemas.auth import UserResponse

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me")
def read_me(user: CurrentUser) -> UserResponse:
    """Return the account that owns the access token."""
    return UserResponse.model_validate(user)