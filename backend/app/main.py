"""Application entry point: wiring, CORS and the shared error format."""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.config import get_settings
from app.routes import auth, users
from app.services.auth_service import (
    AccountSuspended,
    AuthError,
    EmailNotVerified,
    EmailTaken,
    InvalidCredentials,
    InvalidLink,
    SessionExpired,
)

AUTH_ERROR_STATUS: dict[type[AuthError], int] = {
    EmailTaken: status.HTTP_409_CONFLICT,
    InvalidCredentials: status.HTTP_401_UNAUTHORIZED,
    EmailNotVerified: status.HTTP_403_FORBIDDEN,
    AccountSuspended: status.HTTP_403_FORBIDDEN,
    InvalidLink: status.HTTP_400_BAD_REQUEST,
    SessionExpired: status.HTTP_401_UNAUTHORIZED,
}


def error_response(status_code: int, code: str, message: str, **extra: object) -> JSONResponse:
    return JSONResponse({"code": code, "message": message, **extra}, status_code=status_code)


async def handle_auth_error(_: Request, error: AuthError) -> JSONResponse:
    return error_response(AUTH_ERROR_STATUS[type(error)], error.code, error.message)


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

    app = FastAPI(title=settings.app_name)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[str(settings.frontend_origin).rstrip("/")],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.add_exception_handler(AuthError, handle_auth_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(HTTPException, handle_http_error)
    app.include_router(auth.router, prefix=auth.API_PREFIX)
    app.include_router(users.router, prefix=auth.API_PREFIX)
    return app


app = create_app()