"""Request guards: who is calling, and whether their role allows it."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app import security
from app.database import get_db
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.services.auth_service import AccountSuspended, SessionExpired

# auto_error=False so that failures use the application's own error format.
_bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    if credentials is None:
        raise SessionExpired
    try:
        claims = security.decode_access_token(credentials.credentials)
    except security.InvalidToken as error:
        raise SessionExpired from error

    # Read from the database so suspension and role changes apply immediately.
    user = UserRepository(db).get_by_id(claims.user_id)
    if user is None:
        raise SessionExpired
    if user.suspended:
        raise AccountSuspended
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_role(*roles: UserRole) -> Callable[[User], User]:
    """Build a dependency that admits only the given roles."""

    def check_role(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "You do not have access to this."
            )
        return user

    return check_role