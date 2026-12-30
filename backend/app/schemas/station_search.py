"""Map search: the filters a driver can apply and the summary returned."""

from datetime import time

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.charger import ConnectorType


class MapSearch(BaseModel):
    """The visible map area, plus optional filters."""

    south: float = Field(ge=-90, le=90)
    west: float = Field(ge=-180, le=180)
    north: float = Field(ge=-90, le=90)
    east: float = Field(ge=-180, le=180)

    q: str | None = Field(default=None, max_length=100)
    connector: ConnectorType | None = None
    min_power_kw: float | None = Field(default=None, gt=0)
    max_price_paise: int | None = Field(default=None, ge=0)
    available_only: bool = False

    @model_validator(mode="after")
    def area_is_not_inverted(self) -> "MapSearch":
        if self.south >= self.north or self.west >= self.east:
            raise ValueError("The map area is not valid")
        return self


class StationSummary(BaseModel):
    """One map marker. Charger figures cover the chargers that match the filters."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    address: str
    latitude: float
    longitude: float
    opens_at: time
    closes_at: time
    total_chargers: int
    free_chargers: int
    min_price_paise_per_kwh: int | None
    max_power_kw: float | None