"""Request and response shapes for bookings."""

from datetime import datetime
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints

from app.models.booking import BookingStatus

# The browser creates one key per confirmation and resends it on a retry.
IdempotencyKey = Annotated[
    str,
    StringConstraints(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9-]+$"),
]


class BookingRequest(BaseModel):
    charger_id: Annotated[int, Field(gt=0)]
    # Must include a time zone, so the moment is unambiguous.
    start_at: AwareDatetime
    slots: Annotated[int, Field(ge=1)]
    idempotency_key: IdempotencyKey


class BookingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    status: BookingStatus
    start_at: datetime
    end_at: datetime
    price_paise_per_kwh: int
    charger_id: int
    charger_label: str
    station_id: int
    station_name: str


class BusyRange(BaseModel):
    start_at: datetime
    end_at: datetime


class AvailabilityResponse(BaseModel):
    """What the booking screen needs to draw the slot list."""

    slot_minutes: int
    max_slots: int
    advance_days: int
    utc_offset_minutes: int
    busy: list[BusyRange]
