"""A station owner's figures for today, limited to their own stations."""

from datetime import datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import require_role
from app.models.booking import Booking, BookingStatus
from app.models.charger import Charger, ChargerStatus
from app.models.charging import ChargingSession
from app.models.station import Station
from app.models.user import User, UserRole

router = APIRouter(prefix="/owner/dashboard", tags=["owner"])


class ChargerTile(BaseModel):
    id: int
    station_name: str
    label: str
    status: ChargerStatus
    out_of_service: bool


class OwnerBooking(BaseModel):
    """No driver details: the code is enough to identify a booking."""

    code: str
    station_name: str
    charger_label: str
    start_at: datetime
    end_at: datetime
    status: BookingStatus


class Dashboard(BaseModel):
    bookings_today: int
    chargers_in_use: int
    faulty_chargers: int
    revenue_today_paise: int
    chargers: list[ChargerTile]
    bookings: list[OwnerBooking]


@router.get("")
def dashboard(
    owner: Annotated[User, Depends(require_role(UserRole.OWNER))],
    db: Annotated[Session, Depends(get_db)],
) -> Dashboard:
    # "Today" follows the station's clock, not the server's.
    zone = get_settings().station_timezone
    day_start = datetime.combine(datetime.now(zone).date(), time(0), zone)
    day_end = day_start + timedelta(days=1)
    mine = Station.owner_id == owner.id

    chargers = [
        ChargerTile(
            id=charger.id,
            station_name=station_name,
            label=charger.label,
            status=charger.status,
            out_of_service=charger.out_of_service,
        )
        for charger, station_name in db.execute(
            select(Charger, Station.name)
            .join(Station, Station.id == Charger.station_id)
            .where(mine)
            .order_by(Station.name, Charger.label)
        )
    ]

    bookings = [
        OwnerBooking(
            code=booking.code,
            station_name=booking.station_name,
            charger_label=booking.charger_label,
            start_at=booking.start_at,
            end_at=booking.end_at,
            status=booking.status,
        )
        for booking in db.scalars(
            select(Booking)
            .join(Charger, Charger.id == Booking.charger_id)
            .join(Station, Station.id == Charger.station_id)
            .where(
                mine,
                Booking.start_at >= day_start,
                Booking.start_at < day_end,
                Booking.status != BookingStatus.CANCELLED,
            )
            .order_by(Booking.start_at)
        )
    ]

    revenue = db.scalar(
        select(func.coalesce(func.sum(ChargingSession.cost_paise), 0))
        .join(Booking, Booking.id == ChargingSession.booking_id)
        .join(Charger, Charger.id == Booking.charger_id)
        .join(Station, Station.id == Charger.station_id)
        .where(
            mine,
            ChargingSession.ended_at >= day_start,
            ChargingSession.ended_at < day_end,
        )
    )

    return Dashboard(
        bookings_today=len(bookings),
        chargers_in_use=sum(c.status is ChargerStatus.BUSY for c in chargers),
        faulty_chargers=sum(c.status is ChargerStatus.FAULTY for c in chargers),
        revenue_today_paise=revenue,
        chargers=chargers,
        bookings=bookings,
    )