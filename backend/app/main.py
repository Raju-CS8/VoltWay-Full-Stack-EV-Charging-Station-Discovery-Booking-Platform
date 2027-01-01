"""Application entry point: wiring, CORS and the shared error format."""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.config import get_settings
from app.monitor import lifespan
from app import live
from app.routes import account, admin_users, fault_reports, notifications, owner_dashboard
from app.services.charging_service import SessionNotFound
from app.services.device_service import UnknownCharger
from app.routes import auth, bookings, charging, station_search, stations, users
from app.services.auth_service import (
    AccountSuspended,
    AuthError,
    EmailNotVerified,
    EmailTaken,
    InvalidCredentials,
    InvalidLink,
    SessionExpired,
)
from app.services.station_service import (
    ChargerLabelTaken,
    ChargerNotFound,
    StationError,
    StationNotFound,
    StationNotPending,
)

from app.services.booking_service import (
    BookingError, BookingLimitReached, BookingNotFound, ChargerUnavailable,
    CheckInClosed, InvalidChange, InvalidSlot, RequestKeyReused, SlotTaken,
)

ERROR_STATUS: dict[type[Exception], int] = {
    EmailTaken: status.HTTP_409_CONFLICT,
    InvalidCredentials: status.HTTP_401_UNAUTHORIZED,
    EmailNotVerified: status.HTTP_403_FORBIDDEN,
    AccountSuspended: status.HTTP_403_FORBIDDEN,
    InvalidLink: status.HTTP_400_BAD_REQUEST,
    SessionExpired: status.HTTP_401_UNAUTHORIZED,
    StationNotFound: status.HTTP_404_NOT_FOUND,
    ChargerNotFound: status.HTTP_404_NOT_FOUND,
    StationNotPending: status.HTTP_409_CONFLICT,
    ChargerLabelTaken: status.HTTP_409_CONFLICT,
    SessionNotFound: 404, UnknownCharger: 404,
    BookingNotFound: 404, InvalidSlot: 422, ChargerUnavailable: 409, SlotTaken: 409,
    BookingLimitReached: 409, RequestKeyReused: 409, InvalidChange: 409, CheckInClosed: 409,
}


def error_response(status_code: int, code: str, message: str, **extra: object) -> JSONResponse:
    return JSONResponse({"code": code, "message": message, **extra}, status_code=status_code)


async def handle_domain_error(_: Request, error: AuthError | StationError) -> JSONResponse:
    return error_response(ERROR_STATUS[type(error)], error.code, error.message)


async def handle_validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    # Field names and messages only: submitted values (passwords) are never echoed.
    fields = {
        str(item["loc"][-1]): item["msg"].removeprefix("Value error, ")
        for item in error.errors()
    }
    return error_response(422, "VALIDATION_ERROR", "Check the highlighted fields.", fields=fields)


async def handle_http_error(_: Request, error: HTTPException) -> JSONResponse:
    return error_response(error.status_code, "HTTP_ERROR", str(error.detail))


def create_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO)
    settings = get_settings()

    app = FastAPI(title=settings.app_name, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[str(settings.frontend_origin).rstrip("/")],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.add_exception_handler(AuthError, handle_domain_error)
    app.add_exception_handler(StationError, handle_domain_error)
    app.add_exception_handler(BookingError, handle_domain_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(HTTPException, handle_http_error)

    for router in (
        auth.router,
        users.router,
        station_search.router,
        stations.public_router,
        stations.owner_router,
        stations.admin_router,
        bookings.router,
        charging.device_router,
        charging.session_router,
        live.router,
        notifications.router,
        owner_dashboard.router,
        account.router,
        admin_users.router,
        fault_reports.router,
        bookings.charger_router,
    ):
        app.include_router(router, prefix=auth.API_PREFIX)
    return app


app = create_app()









