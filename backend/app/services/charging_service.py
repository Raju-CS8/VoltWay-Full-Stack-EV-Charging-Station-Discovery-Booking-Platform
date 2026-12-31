"""Charging sessions: meter readings, stopping and the running bill."""

from datetime import datetime, timezone

from sqlalchemy import Select, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus
from app.models.charging import ChargingSession, MeterReading
from app.models.user import User
from app.services.booking_service import ALLOWED_CHANGES, BookingError, InvalidChange
from app.services.pricing import PricingStrategy


class SessionNotFound(BookingError):
    code = "SESSION_NOT_FOUND"
    message = "Charging session not found."


class ChargingService:
    def __init__(self, session: Session, pricing: PricingStrategy) -> None:
        self._session = session
        self._pricing = pricing

    def get_for_driver(self, driver: User, booking_id: int) -> ChargingSession:
        self.finish_overdue()
        return self._driver_session(driver, booking_id)

    def stop(self, driver: User, booking_id: int) -> ChargingSession:
        self.finish_overdue()
        charging = self._driver_session(driver, booking_id, lock=True)
        if charging.ended_at is not None:
            raise InvalidChange
        self._end(charging, BookingStatus.COMPLETED, self._now())
        self._session.commit()
        return charging

    def record_reading(
        self, charger_id: int, sequence: int, energy_wh: int
    ) -> ChargingSession | None:
        """Apply a meter reading. Returns None if nothing is charging there."""
        self.finish_overdue()
        charging = self._running_on(charger_id)
        if charging is None:
            return None
        # A duplicate sequence number is ignored by the database.
        self._session.execute(
            insert(MeterReading)
            .values(session_id=charging.id, sequence=sequence, energy_wh=energy_wh)
            .on_conflict_do_nothing(index_elements=["session_id", "sequence"])
        )
        # Readings are running totals, so a late, smaller one changes nothing.
        if energy_wh > charging.energy_wh:
            charging.energy_wh = energy_wh
            charging.cost_paise = self._pricing.cost_paise(
                energy_wh, charging.booking.price_paise_per_kwh
            )
        self._session.commit()
        return charging

    def fail_on_charger(self, charger_id: int) -> ChargingSession | None:
        """The charger became faulty. Only the recorded energy is billed."""
        charging = self._running_on(charger_id)
        if charging:
            self._end(charging, BookingStatus.FAILED, self._now())
            self._session.commit()
        return charging

    def finish_overdue(self) -> list[ChargingSession]:
        """Stop sessions whose booked time is over."""
        statement = self._running().where(Booking.end_at <= self._now())
        overdue = list(self._session.scalars(statement))
        for charging in overdue:
            self._end(charging, BookingStatus.COMPLETED, charging.booking.end_at)
        self._session.commit()
        return overdue

    def _running(self) -> Select:
        return (
            select(ChargingSession)
            .join(Booking)
            .where(ChargingSession.ended_at.is_(None))
            .with_for_update(of=ChargingSession)
        )

    def _running_on(self, charger_id: int) -> ChargingSession | None:
        return self._session.scalar(
            self._running().where(Booking.charger_id == charger_id)
        )

    def _driver_session(
        self, driver: User, booking_id: int, lock: bool = False
    ) -> ChargingSession:
        statement = (
            select(ChargingSession)
            .join(Booking)
            .where(Booking.id == booking_id, Booking.driver_id == driver.id)
        )
        if lock:
            statement = statement.with_for_update(of=ChargingSession)
        charging = self._session.scalar(statement)
        if charging is None:
            raise SessionNotFound
        return charging

    def _end(
        self, charging: ChargingSession, status: BookingStatus, at: datetime
    ) -> None:
        if status not in ALLOWED_CHANGES.get(charging.booking.status, frozenset()):
            raise InvalidChange
        charging.booking.status = status
        charging.ended_at = at

    @staticmethod
    def _now() -> datetime:
        return datetime.now(timezone.utc)