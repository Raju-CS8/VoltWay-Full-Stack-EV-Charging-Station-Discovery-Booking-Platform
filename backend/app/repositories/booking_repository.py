"""Database access for bookings. Never commits."""

from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.booking import BLOCKING_STATUSES, Booking, BookingStatus
from app.models.user import User


class BookingRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def lock_driver(self, driver_id: int) -> None:
        """Hold the driver's row until commit.

        One driver's simultaneous requests then run one at a time, so the
        booking limit and the idempotency check cannot be bypassed.
        """
        self._session.execute(
            select(User.id).where(User.id == driver_id).with_for_update()
        )

    def find_by_key(self, driver_id: int, idempotency_key: str) -> Booking | None:
        statement = select(Booking).where(
            Booking.driver_id == driver_id,
            Booking.idempotency_key == idempotency_key,
        )
        return self._session.scalar(statement)

    def count_upcoming(self, driver_id: int) -> int:
        statement = select(func.count(Booking.id)).where(
            Booking.driver_id == driver_id,
            Booking.status == BookingStatus.CONFIRMED,
        )
        return self._session.scalar(statement)

    def add(self, booking: Booking) -> Booking:
        """Raises IntegrityError if the slot overlaps another booking."""
        self._session.add(booking)
        self._session.flush()
        return booking

    def get_owned(self, booking_id: int, driver_id: int) -> Booking | None:
        """Locks the row, so two status changes cannot happen at once."""
        statement = (
            select(Booking)
            .where(Booking.id == booking_id, Booking.driver_id == driver_id)
            .with_for_update()
        )
        return self._session.scalar(statement)

    def list_by_driver(self, driver_id: int) -> list[Booking]:
        statement = (
            select(Booking)
            .where(Booking.driver_id == driver_id)
            .order_by(Booking.start_at.desc())
        )
        return list(self._session.scalars(statement))

    def list_blocking(
        self, charger_id: int, start_at: datetime, end_at: datetime
    ) -> list[Booking]:
        """Bookings that hold the charger at any point in the given range."""
        statement = (
            select(Booking)
            .where(
                Booking.charger_id == charger_id,
                Booking.status.in_(BLOCKING_STATUSES),
                Booking.start_at < end_at,
                Booking.end_at > start_at,
            )
            .order_by(Booking.start_at)
        )
        return list(self._session.scalars(statement))

    def expire_missed(self, started_before: datetime) -> None:
        """Free the slots of drivers who did not check in in time."""
        self._session.execute(
            update(Booking)
            .where(
                Booking.status == BookingStatus.CONFIRMED,
                Booking.start_at < started_before,
            )
            .values(status=BookingStatus.EXPIRED)
        )