"""Request and response shapes for stations and chargers."""

from datetime import time
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.models.charger import ChargerStatus, ConnectorType
from app.models.station import StationApproval


def _text(max_length: int):
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length),
    ]


class StationInput(BaseModel):
    name: _text(120)
    address: _text(300)
    latitude: Annotated[float, Field(ge=-90, le=90)]
    longitude: Annotated[float, Field(ge=-180, le=180)]
    opens_at: time
    closes_at: time

    @field_validator("opens_at", "closes_at")
    @classmethod
    def local_time_only(cls, value: time) -> time:
        if value.tzinfo is not None:
            raise ValueError("Give the station's local time without a time zone")
        return value


class ChargerInput(BaseModel):
    label: _text(40)
    connector: ConnectorType
    power_kw: Annotated[Decimal, Field(gt=0, le=1000, max_digits=5, decimal_places=1)]
    price_paise_per_kwh: Annotated[int, Field(ge=0, le=100_000)]
    out_of_service: bool = False


class RejectionRequest(BaseModel):
    reason: _text(500)


class ChargerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    station_id: int
    label: str
    connector: ConnectorType
    power_kw: float
    price_paise_per_kwh: int
    status: ChargerStatus
    out_of_service: bool


class StationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    address: str
    latitude: float
    longitude: float
    opens_at: time
    closes_at: time
    approval: StationApproval
    rejection_reason: str | None


class StationDetailResponse(StationResponse):
    chargers: list[ChargerResponse]