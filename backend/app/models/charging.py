"""A charging session and the meter readings received during it."""

from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.booking import Booking


class ChargingSession(Base):
    __tablename__ = "sessions"
    __table_args__ = (
        CheckConstraint("energy_wh >= 0", name="energy_not_negative"),
        CheckConstraint("cost_paise >= 0", name="cost_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # One booking has at most one session.
    booking_id: Mapped[int] = mapped_column(
        ForeignKey("bookings.id", ondelete="RESTRICT"), unique=True
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    # Empty while the session is running.
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    energy_wh: Mapped[int] = mapped_column(server_default="0")
    cost_paise: Mapped[int] = mapped_column(server_default="0")

    booking: Mapped[Booking] = relationship(lazy="selectin")


class MeterReading(Base):
    __tablename__ = "meter_readings"
    __table_args__ = (
        # A reading that is delivered twice is stored once.
        UniqueConstraint("session_id", "sequence"),
        CheckConstraint("energy_wh >= 0", name="energy_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("sessions.id", ondelete="CASCADE")
    )
    sequence: Mapped[int]
    # Total energy since the session began, not the amount since the last reading,
    # so a lost or late message does not change the bill.
    energy_wh: Mapped[int]
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )