"""Time-based work that no request triggers."""

import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI

from app.config import get_settings
from app.database import get_session_factory
from app.live import start_listener
from app.routes.notifications import create_reminders
from app.repositories.booking_repository import BookingRepository
from app.services.charging_service import ChargingService
from app.services.device_service import DeviceService
from app.services.pricing import EnergyPricing

logger = logging.getLogger(__name__)


def run_checks() -> None:
    settings = get_settings()
    with get_session_factory()() as session:
        charging = ChargingService(session, EnergyPricing())
        devices = DeviceService(session, charging, settings.charger_timeout_seconds)
        devices.mark_silent_chargers_offline()
        charging.finish_overdue()

        window = timedelta(minutes=settings.booking_checkin_window_minutes)
        BookingRepository(session).expire_missed(datetime.now(timezone.utc) - window)
        create_reminders(session)
        session.commit()


async def _repeat(interval_seconds: float) -> None:
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            # Database work runs in a thread, so requests are not blocked.
            await asyncio.to_thread(run_checks)
        except Exception:
            logger.exception("Background check failed; it will run again")


@asynccontextmanager
async def lifespan(_: FastAPI):
    interval = get_settings().charger_timeout_seconds / 3
    task = asyncio.create_task(_repeat(interval))
    stop_listening = start_listener(asyncio.get_running_loop())
    yield
    stop_listening()
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task

