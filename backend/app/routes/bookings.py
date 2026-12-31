"""HTTP layer for bookings. Rules live in BookingService."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import require_role
from app.models.user import User, UserRole
from app.schemas.booking import (
    AvailabilityResponse,
    BookingRequest,
    BookingResponse,
    BusyRange,
)
from app.services.booking_service import BookingRules, BookingService

router = APIRouter(prefix="/bookings", tags=["bookings"])
charger_router = APIRouter(prefix="/chargers", tags=["bookings"])


def get_booking_rules() -> BookingRules:
    settings = get_settings()
    return BookingRules(
        slot_minutes=settings.booking_slot_minutes,
        max_slots=settings.booking_max_slots,
        max_upcoming=settings.booking_max_upcoming,
        advance_days=settings.booking_advance_days,
        checkin_window_minutes=settings.booking_checkin_window_minutes,
        station_timezone=settings.station_timezone,
    )


Rules = Annotated[BookingRules, Depends(get_booking_rules)]


def get_booking_service(
    db: Annotated[Session, Depends(get_db)], rules: Rules
) -> BookingService:
    return BookingService(db, rules)


Service = Annotated[BookingService, Depends(get_booking_service)]
Driver = Annotated[User, Depends(require_role(UserRole.DRIVER))]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_booking(
    data: BookingRequest, driver: Driver, service: Service
) -> BookingResponse:
    return service.create(
        driver, data.charger_id, data.start_at, data.slots, data.idempotency_key
    )


@router.get("")
def my_bookings(driver: Driver, service: Service) -> list[BookingResponse]:
    return service.list_for_driver(driver)


@router.post("/{booking_id}/cancel")
def cancel_booking(booking_id: int, driver: Driver, service: Service) -> BookingResponse:
    return service.cancel(driver, booking_id)


@router.post("/{booking_id}/check-in")
def check_in(booking_id: int, driver: Driver, service: Service) -> BookingResponse:
    return service.check_in(driver, booking_id)


@charger_router.get("/{charger_id}/availability")
def availability(
    charger_id: int,
    start_at: Annotated[AwareDatetime, Query()],
    end_at: Annotated[AwareDatetime, Query()],
    driver: Driver,
    service: Service,
    rules: Rules,
) -> AvailabilityResponse:
    longest = timedelta(days=rules.advance_days + 1)
    if not timedelta(0) < end_at - start_at <= longest:
        raise HTTPException(422, "The time range is not valid.")
    busy = [
        BusyRange(start_at=start, end_at=end)
        for start, end in service.busy_ranges(charger_id, start_at, end_at)
    ]
    return AvailabilityResponse(
        slot_minutes=rules.slot_minutes,
        max_slots=rules.max_slots,
        advance_days=rules.advance_days,
        utc_offset_minutes=int(start_at.astimezone(rules.station_timezone).utcoffset().total_seconds() // 60),
        busy=busy,
    )
