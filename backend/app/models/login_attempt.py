"""Counter used to limit repeated login attempts."""

from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class LoginAttempt(Base):
    __tablename__ = "login_attempts"

    # SHA-256 of who is trying, so raw emails and IP addresses are not stored here.
    key_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    attempts: Mapped[int]
    # When this time passes, the count starts again from zero.
    window_ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))