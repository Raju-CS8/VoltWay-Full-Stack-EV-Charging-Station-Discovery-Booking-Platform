"""HTTP layer for chargers (device key) and drivers' charging sessions."""

import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import require_role
from app.models.user import User, UserRole
from app.schemas.charging import HeartbeatMessage, ReadingMessage, SessionResponse
from app.services.charging_service import ChargingService
from app.services.device_service import DeviceService, HeartbeatReply
from app.services.pricing import EnergyPricing


def require_device_key(x_device_key: Annotated[str, Header()] = "") -> None:
    expected = get_settings().device_key.get_secret_value()
    # Constant-time comparison, so the key cannot be guessed from response timing.
    if not secrets.compare_digest(x_device_key.encode(), expected.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid device key.")


def get_charging_service(db: Annotated[Session, Depends(get_db)]) -> ChargingService:
    return ChargingService(db, EnergyPricing())


Charging = Annotated[ChargingService, Depends(get_charging_service)]


def get_device_service(
    db: Annotated[Session, Depends(get_db)], charging: Charging
) -> DeviceService:
    return DeviceService(db, charging, get_settings().charger_timeout_seconds)


Devices = Annotated[DeviceService, Depends(get_device_service)]
Driver = Annotated[User, Depends(require_role(UserRole.DRIVER))]

device_router = APIRouter(
    prefix="/device/chargers",
    tags=["device"],
    dependencies=[Depends(require_device_key)],
)
session_router = APIRouter(prefix="/sessions", tags=["sessions"])


@device_router.post("/{charger_id}/heartbeat")
def heartbeat(
    charger_id: int, message: HeartbeatMessage, devices: Devices
) -> HeartbeatReply:
    return devices.heartbeat(charger_id, message.status)


@device_router.post("/{charger_id}/readings")
def reading(
    charger_id: int, message: ReadingMessage, charging: Charging
) -> dict[str, bool]:
    session = charging.record_reading(charger_id, message.sequence, message.energy_wh)
    return {"accepted": session is not None}


@session_router.get("/{booking_id}")
def session_details(
    booking_id: int, driver: Driver, charging: Charging
) -> SessionResponse:
    return SessionResponse.from_session(charging.get_for_driver(driver, booking_id))


@session_router.post("/{booking_id}/stop")
def stop_session(
    booking_id: int, driver: Driver, charging: Charging
) -> SessionResponse:
    return SessionResponse.from_session(charging.stop(driver, booking_id))