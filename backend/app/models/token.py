"""Single-use and session tokens. Only a hash of each token is stored."""

from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, ForeignKey, Index, String, func
from sqlalchemy import Enum as SqlEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class TokenType(str, Enum):
    VERIFY_EMAIL = "VERIFY_EMAIL"
    RESET_PASSWORD = "RESET_PASSWORD"
    REFRESH = "REFRESH"


class Token(Base):
    __tablename__ = "tokens"
    __table_args__ = (Index(None, "user_id", "type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    type: Mapped[TokenType] = mapped_column(
        SqlEnum(
            TokenType,
            name="token_type",
            native_enum=False,
            create_constraint=True,
            length=20,
        )
    )
    # Hex SHA-256 digest (64 characters) of a long random token.
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Set when the token is consumed or revoked; a set value means unusable.
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )