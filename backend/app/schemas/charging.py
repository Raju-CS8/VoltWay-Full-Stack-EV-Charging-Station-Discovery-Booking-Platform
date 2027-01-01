"""Charger messages and charging session responses."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field

from app.models.booking import BookingStatus
from app.models.charger import ChargerStatus
from app.models.charging import ChargingSession

# A generous ceiling that still rejects nonsense values.
MAX_ENERGY_WH = 2_000_000


class HeartbeatMessage(BaseModel):
    status: ChargerStatus


class ReadingMessage(BaseModel):
    sequence: Annotated[int, Field(ge=1, le=2_000_000_000)]
    energy_wh: Annotated[int, Field(ge=0, le=MAX_ENERGY_WH)]


class SessionResponse(BaseModel):
    booking_id: int
    status: BookingStatus
    station_name: str
    charger_label: str
    started_at: datetime
    ended_at: datetime | None
    booked_start_at: datetime
    booked_end_at: datetime
    energy_wh: int
    cost_paise: int
    price_paise_per_kwh: int

    @classmethod
    def from_session(cls, charging: ChargingSession) -> "SessionResponse":
        booking = charging.booking
        return cls(
            booking_id=booking.id,
            status=booking.status,
            station_name=booking.station_name,
            charger_label=booking.charger_label,
            started_at=charging.started_at,
            ended_at=charging.ended_at,
            booked_start_at=booking.start_at,
            booked_end_at=booking.end_at,
            energy_wh=charging.energy_wh,
            cost_paise=charging.cost_paise,
            price_paise_per_kwh=booking.price_paise_per_kwh,
        )