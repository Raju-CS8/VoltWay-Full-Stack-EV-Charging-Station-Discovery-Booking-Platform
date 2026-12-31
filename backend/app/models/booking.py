"""A driver's reservation of one charger for a time range."""

from datetime import datetime
from enum import Enum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String
from sqlalchemy import Enum as SqlEnum
from sqlalchemy import UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.charger import Charger


class BookingStatus(str, Enum):
    CONFIRMED = "CONFIRMED"
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"
    FAILED = "FAILED"


# Bookings in these states hold the charger.
BLOCKING_STATUSES = (BookingStatus.CONFIRMED, BookingStatus.ACTIVE)


class Booking(TimestampMixin, Base):
    """Overlapping bookings are rejected by the ex_bookings_no_overlap
    database constraint, which is created in the bookings migration.
    """

    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint("end_at > start_at", name="ends_after_start"),
        # A repeated request from one driver cannot create a second booking.
        UniqueConstraint("driver_id", "idempotency_key"),
        Index(None, "driver_id", "status"),
        Index(None, "charger_id", "start_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Shown to the driver and used to identify the booking at the station.
    code: Mapped[str] = mapped_column(String(12), unique=True)
    driver_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    charger_id: Mapped[int] = mapped_column(
        ForeignKey("chargers.id", ondelete="RESTRICT")
    )
    # The range includes the start and excludes the end.
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[BookingStatus] = mapped_column(
        SqlEnum(
            BookingStatus,
            name="booking_status",
            native_enum=False,
            create_constraint=True,
            length=20,
        ),
        server_default=BookingStatus.CONFIRMED.value,
    )
    # Copied at booking time, so a later price change does not affect it.
    price_paise_per_kwh: Mapped[int]
    idempotency_key: Mapped[str] = mapped_column(String(64))

    charger: Mapped[Charger] = relationship(lazy="selectin")

    @property
    def charger_label(self) -> str:
        return self.charger.label

    @property
    def station_id(self) -> int:
        return self.charger.station_id

    @property
    def station_name(self) -> str:
        return self.charger.station.name