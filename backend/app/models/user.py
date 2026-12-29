"""User account model."""

from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, Index, String, false, func
from sqlalchemy import Enum as SqlEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class UserRole(str, Enum):
    DRIVER = "DRIVER"
    OWNER = "OWNER"
    ADMIN = "ADMIN"


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    # 254 is the practical maximum length of an email address.
    email: Mapped[str] = mapped_column(String(254))
    password_hash: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(20))
    role: Mapped[UserRole] = mapped_column(
        SqlEnum(
            UserRole,
            name="role",
            native_enum=False,  # VARCHAR + CHECK is easier to migrate
            create_constraint=True,
            length=20,
        )
    )
    verified: Mapped[bool] = mapped_column(server_default=false())
    suspended: Mapped[bool] = mapped_column(server_default=false())
    terms_accepted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


# The database rejects the same email in a different letter case,
# even when two signups arrive at the same moment.
Index("uq_users_email_lower", func.lower(User.email), unique=True)