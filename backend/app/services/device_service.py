"""Messages from chargers: heartbeats, faults and silence."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.charger import Charger, ChargerStatus
from app.models.charging import ChargingSession
from app.services.booking_service import BookingError
from app.services.charging_service import ChargingService


class UnknownCharger(BookingError):
    code = "UNKNOWN_CHARGER"
    message = "No charger has this id."


@dataclass(frozen=True)
class HeartbeatReply:
    """Tells the charger whether it should be delivering energy."""

    charging: bool
    energy_wh: int
    max_power_kw: Decimal


class DeviceService:
    def __init__(
        self, session: Session, charging: ChargingService, timeout_seconds: int
    ) -> None:
        self._session = session
        self._charging = charging
        self._timeout = timedelta(seconds=timeout_seconds)

    def heartbeat(self, charger_id: int, status: ChargerStatus) -> HeartbeatReply:
        charger = self._session.get(Charger, charger_id)
        if charger is None:
            raise UnknownCharger
        charger.status = status
        charger.last_heartbeat = datetime.now(timezone.utc)
        self._session.commit()

        if status is ChargerStatus.FAULTY:
            self._charging.fail_on_charger(charger_id)
        self._charging.finish_overdue()

        running = self._session.scalar(
            select(ChargingSession)
            .join(Booking)
            .where(
                Booking.charger_id == charger_id,
                ChargingSession.ended_at.is_(None),
            )
        )
        return HeartbeatReply(
            charging=running is not None,
            energy_wh=running.energy_wh if running else 0,
            max_power_kw=charger.power_kw,
        )

    def mark_silent_chargers_offline(self) -> list[int]:
        """Returns the ids of chargers that have just gone offline."""
        cutoff = datetime.now(timezone.utc) - self._timeout
        statement = (
            update(Charger)
            .where(
                Charger.status != ChargerStatus.OFFLINE,
                Charger.last_heartbeat < cutoff,
            )
            .values(status=ChargerStatus.OFFLINE)
            .returning(Charger.id)
        )
        ids = list(self._session.scalars(statement))
        self._session.commit()
        return ids