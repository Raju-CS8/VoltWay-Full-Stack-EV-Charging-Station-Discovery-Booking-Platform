"""In-app alerts shown to one user."""

from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy import Enum as SqlEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class NotificationKind(str, Enum):
    BOOKING_CONFIRMED = "BOOKING_CONFIRMED"
    BOOKING_REMINDER = "BOOKING_REMINDER"
    BOOKING_EXPIRED = "BOOKING_EXPIRED"
    CHARGER_FAULT = "CHARGER_FAULT"
    SESSION_ENDED = "SESSION_ENDED"


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        # The same alert is never created twice for one booking.
        UniqueConstraint("user_id", "booking_id", "kind"),
        Index(None, "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    booking_id: Mapped[int | None] = mapped_column(
        ForeignKey("bookings.id", ondelete="CASCADE")
    )
    kind: Mapped[NotificationKind] = mapped_column(
        SqlEnum(
            NotificationKind,
            name="notification_kind",
            native_enum=False,
            create_constraint=True,
            length=30,
        )
    )
    message: Mapped[str] = mapped_column(String(300))
    # Empty until the user has seen it.
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )