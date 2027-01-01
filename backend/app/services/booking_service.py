"""Booking rules: who may book which slot, and how a booking changes."""

import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone, tzinfo

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger, ChargerStatus
from app.models.charging import ChargingSession
from app.models.station import Station, StationApproval
from app.models.user import User
from app.repositories.booking_repository import BookingRepository

OVERLAP_CONSTRAINT = "ex_bookings_no_overlap"
# No 0/O or 1/I, so a code can be read aloud without mistakes.
CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
CODE_LENGTH = 8

ALLOWED_CHANGES: dict[BookingStatus, frozenset[BookingStatus]] = {
    BookingStatus.CONFIRMED: frozenset(
        {BookingStatus.ACTIVE, BookingStatus.CANCELLED, BookingStatus.EXPIRED}
    ),
    BookingStatus.ACTIVE: frozenset({BookingStatus.COMPLETED, BookingStatus.FAILED}),
}


@dataclass(frozen=True)
class BookingRules:
    """Limits, supplied from configuration."""

    slot_minutes: int
    max_slots: int
    max_upcoming: int
    advance_days: int
    checkin_window_minutes: int
    station_timezone: tzinfo


class BookingError(Exception):
    code: str
    message: str


class BookingNotFound(BookingError):
    code = "BOOKING_NOT_FOUND"
    message = "Booking not found."


class ChargerUnavailable(BookingError):
    code = "CHARGER_UNAVAILABLE"
    message = "This charger cannot be booked."


class InvalidSlot(BookingError):
    code = "INVALID_SLOT"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class SlotTaken(BookingError):
    code = "SLOT_TAKEN"
    message = "This slot was just taken. Choose another time."


class BookingLimitReached(BookingError):
    code = "BOOKING_LIMIT"
    message = "You already have the maximum number of upcoming bookings."


class RequestKeyReused(BookingError):
    code = "REQUEST_KEY_REUSED"
    message = "This request was already used for a different booking."


class InvalidChange(BookingError):
    code = "INVALID_BOOKING_CHANGE"
    message = "This booking can no longer be changed that way."


class CheckInClosed(BookingError):
    code = "CHECKIN_CLOSED"
    message = "Check-in is open only for a short time from the start of your slot."


class BookingService:
    def __init__(self, session: Session, rules: BookingRules) -> None:
        self._session = session
        self._rules = rules
        self._bookings = BookingRepository(session)

    def create(
        self,
        driver: User,
        charger_id: int,
        start_at: datetime,
        slots: int,
        idempotency_key: str,
    ) -> Booking:
        self._expire_missed()
        end_at = start_at + timedelta(minutes=slots * self._rules.slot_minutes)
        # Locks are always taken driver first, then charger, to avoid deadlocks.
        self._bookings.lock_driver(driver.id)

        previous = self._bookings.find_by_key(driver.id, idempotency_key)
        if previous:
            requested = (charger_id, start_at, end_at)
            if (previous.charger_id, previous.start_at, previous.end_at) != requested:
                raise RequestKeyReused
            return previous

        charger, station = self._bookable_charger(charger_id)
        self._validate_slot(station, start_at, end_at, slots)
        if self._bookings.count_upcoming(driver.id) >= self._rules.max_upcoming:
            raise BookingLimitReached
        if self._bookings.list_blocking(charger.id, start_at, end_at):
            raise SlotTaken

        booking = Booking(
            code="".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH)),
            driver_id=driver.id,
            charger_id=charger.id,
            start_at=start_at,
            end_at=end_at,
            price_paise_per_kwh=charger.price_paise_per_kwh,
            idempotency_key=idempotency_key,
        )
        try:
            self._bookings.add(booking)
            self._session.commit()
        except IntegrityError as error:
            self._session.rollback()
            if error.orig.diag.constraint_name == OVERLAP_CONSTRAINT:
                raise SlotTaken from error
            raise
        return booking

    def list_for_driver(self, driver: User) -> list[Booking]:
        self._expire_missed()
        return self._bookings.list_by_driver(driver.id)

    def busy_ranges(
        self, charger_id: int, start_at: datetime, end_at: datetime
    ) -> list[tuple[datetime, datetime]]:
        """Taken times only; nothing about who booked them."""
        self._expire_missed()
        return [
            (b.start_at, b.end_at)
            for b in self._bookings.list_blocking(charger_id, start_at, end_at)
        ]

    def cancel(self, driver: User, booking_id: int) -> Booking:
        self._expire_missed()
        booking = self._owned(driver, booking_id)
        if booking.start_at <= self._now():
            raise InvalidChange
        return self._change(booking, BookingStatus.CANCELLED)

    def check_in(self, driver: User, booking_id: int) -> Booking:
        self._expire_missed()
        booking = self._owned(driver, booking_id)
        window = timedelta(minutes=self._rules.checkin_window_minutes)
        if booking.status is BookingStatus.CONFIRMED:
            if not booking.start_at <= self._now() <= booking.start_at + window:
                raise CheckInClosed
        self._session.add(ChargingSession(booking_id=booking.id))
        return self._change(booking, BookingStatus.ACTIVE)

    def _change(self, booking: Booking, new_status: BookingStatus) -> Booking:
        if new_status not in ALLOWED_CHANGES.get(booking.status, frozenset()):
            raise InvalidChange
        booking.status = new_status
        self._session.commit()
        return booking

    def _owned(self, driver: User, booking_id: int) -> Booking:
        booking = self._bookings.get_owned(booking_id, driver.id)
        if booking is None:
            raise BookingNotFound
        return booking

    def _bookable_charger(self, charger_id: int) -> tuple[Charger, Station]:
        charger = self._session.get(Charger, charger_id, with_for_update=True)
        if (
            charger is None
            or charger.out_of_service
            or charger.status is ChargerStatus.FAULTY
        ):
            raise ChargerUnavailable
        station = self._session.get(Station, charger.station_id)
        if station.approval is not StationApproval.APPROVED:
            raise ChargerUnavailable
        return charger, station

    def _validate_slot(
        self, station: Station, start_at: datetime, end_at: datetime, slots: int
    ) -> None:
        if not 1 <= slots <= self._rules.max_slots:
            raise InvalidSlot("Choose a valid booking length.")
        now = self._now()
        if start_at <= now:
            raise InvalidSlot("Choose a time in the future.")
        if start_at > now + timedelta(days=self._rules.advance_days):
            raise InvalidSlot("That date is too far ahead.")

        local_start = start_at.astimezone(self._rules.station_timezone)
        minutes = local_start.hour * 60 + local_start.minute
        if (
            minutes % self._rules.slot_minutes
            or local_start.second
            or local_start.microsecond
        ):
            raise InvalidSlot("Choose a start time from the list of slots.")
        if not self._within_hours(station, local_start, end_at):
            raise InvalidSlot("The station is closed for part of that time.")

    def _within_hours(
        self, station: Station, local_start: datetime, end_at: datetime
    ) -> bool:
        if station.opens_at == station.closes_at:
            return True
        # The previous day is checked too, for stations open past midnight.
        for days_back in (0, 1):
            day = local_start.date() - timedelta(days=days_back)
            zone = self._rules.station_timezone
            opens = datetime.combine(day, station.opens_at, zone)
            closes = datetime.combine(day, station.closes_at, zone)
            if closes <= opens:
                closes += timedelta(days=1)
            if opens <= local_start and end_at <= closes:
                return True
        return False

    def _expire_missed(self) -> None:
        window = timedelta(minutes=self._rules.checkin_window_minutes)
        self._bookings.expire_missed(self._now() - window)
        # Committed on its own, so these row locks are not held any longer.
        self._session.commit()

    @staticmethod
    def _now() -> datetime:
        return datetime.now(timezone.utc)
