"""Admin user management: find, suspend and restore accounts."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_role
from app.models.audit_log import AuditAction, AuditLog
from app.models.token import TokenType
from app.models.user import User, UserRole
from app.repositories.token_repository import TokenRepository

PAGE_SIZE = 50

router = APIRouter(prefix="/admin/users", tags=["admin"])
Admin = Annotated[User, Depends(require_role(UserRole.ADMIN))]
Db = Annotated[Session, Depends(get_db)]


class ManagedUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: UserRole
    verified: bool
    suspended: bool


@router.get("")
def list_users(
    admin: Admin, db: Db, q: Annotated[str, Query(max_length=100)] = ""
) -> list[ManagedUser]:
    statement = select(User).order_by(User.id).limit(PAGE_SIZE)
    if q.strip():
        statement = statement.where(
            or_(
                User.name.icontains(q.strip(), autoescape=True),
                User.email.icontains(q.strip(), autoescape=True),
            )
        )
    return [ManagedUser.model_validate(user) for user in db.scalars(statement)]


def _set_suspended(db: Session, admin: User, user_id: int, suspended: bool) -> ManagedUser:
    user = db.get(User, user_id, with_for_update=True)
    if user is None:
        raise HTTPException(404, "User not found.")
    # Stops admins locking themselves or each other out.
    if user.role is UserRole.ADMIN:
        raise HTTPException(409, "Admin accounts cannot be suspended.")
    if user.suspended != suspended:
        user.suspended = suspended
        if suspended:
            TokenRepository(db).revoke_all(user.id, TokenType.REFRESH)
        action = AuditAction.USER_SUSPENDED if suspended else AuditAction.USER_RESTORED
        db.add(AuditLog(admin_id=admin.id, action=action, target_id=user.id))
    db.commit()
    return ManagedUser.model_validate(user)


@router.post("/{user_id}/suspend")
def suspend(user_id: int, admin: Admin, db: Db) -> ManagedUser:
    return _set_suspended(db, admin, user_id, True)


@router.post("/{user_id}/restore")
def restore(user_id: int, admin: Admin, db: Db) -> ManagedUser:
    return _set_suspended(db, admin, user_id, False)