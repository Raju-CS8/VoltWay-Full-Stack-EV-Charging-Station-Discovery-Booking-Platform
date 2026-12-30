"""HTTP layer for stations and chargers. Rules live in StationService."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models.user import User, UserRole
from app.schemas.station import (
    ChargerInput,
    ChargerResponse,
    RejectionRequest,
    StationDetailResponse,
    StationInput,
    StationResponse,
)
from app.services.station_service import StationService

public_router = APIRouter(prefix="/stations", tags=["stations"])
owner_router = APIRouter(prefix="/owner/stations", tags=["owner"])
admin_router = APIRouter(prefix="/admin/stations", tags=["admin"])

_optional_bearer = HTTPBearer(auto_error=False)


def get_optional_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(_optional_bearer)
    ],
    db: Annotated[Session, Depends(get_db)],
) -> User | None:
    """Visitors are allowed; a token that is sent must still be valid."""
    if credentials is None:
        return None
    return get_current_user(credentials, db)


def get_station_service(db: Annotated[Session, Depends(get_db)]) -> StationService:
    return StationService(db)


Service = Annotated[StationService, Depends(get_station_service)]
Owner = Annotated[User, Depends(require_role(UserRole.OWNER))]
Admin = Annotated[User, Depends(require_role(UserRole.ADMIN))]
Viewer = Annotated[User | None, Depends(get_optional_user)]


@public_router.get("/{station_id}")
def station_details(
    station_id: int, service: Service, viewer: Viewer
) -> StationDetailResponse:
    station = service.get_visible(station_id, viewer)
    summary = StationResponse.model_validate(station)
    chargers = [
        ChargerResponse.model_validate(charger)
        for charger in service.chargers_of(station)
    ]
    return StationDetailResponse(**summary.model_dump(), chargers=chargers)


@owner_router.get("")
def my_stations(owner: Owner, service: Service) -> list[StationResponse]:
    return service.list_owned(owner.id)


@owner_router.post("", status_code=status.HTTP_201_CREATED)
def create_station(
    data: StationInput, owner: Owner, service: Service
) -> StationResponse:
    return service.create_station(owner, data)


@owner_router.put("/{station_id}")
def update_station(
    station_id: int, data: StationInput, owner: Owner, service: Service
) -> StationResponse:
    return service.update_station(owner, station_id, data)


@owner_router.post("/{station_id}/chargers", status_code=status.HTTP_201_CREATED)
def add_charger(
    station_id: int, data: ChargerInput, owner: Owner, service: Service
) -> ChargerResponse:
    return service.add_charger(owner, station_id, data)


@owner_router.put("/{station_id}/chargers/{charger_id}")
def update_charger(
    station_id: int,
    charger_id: int,
    data: ChargerInput,
    owner: Owner,
    service: Service,
) -> ChargerResponse:
    return service.update_charger(owner, station_id, charger_id, data)


@admin_router.get("/pending")
def pending_stations(admin: Admin, service: Service) -> list[StationResponse]:
    return service.list_pending()


@admin_router.post("/{station_id}/approve")
def approve_station(station_id: int, admin: Admin, service: Service) -> StationResponse:
    return service.approve(admin, station_id)


@admin_router.post("/{station_id}/reject")
def reject_station(
    station_id: int, data: RejectionRequest, admin: Admin, service: Service
) -> StationResponse:
    return service.reject(admin, station_id, data.reason)