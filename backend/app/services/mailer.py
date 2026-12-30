"""Delivery of account links, behind an interface so providers can be swapped."""

import logging
from typing import Protocol
from urllib.parse import urlencode

from app.config import Environment, get_settings

logger = logging.getLogger(__name__)


class Mailer(Protocol):
    def send_verification(self, email: str, token: str) -> None: ...

    def send_password_reset(self, email: str, token: str) -> None: ...


def build_link(path: str, token: str) -> str:
    origin = str(get_settings().frontend_origin).rstrip("/")
    return f"{origin}{path}?{urlencode({'token': token})}"


class ConsoleMailer:
    """Writes links to the server log. For development and tests only."""

    def send_verification(self, email: str, token: str) -> None:
        logger.info("Verification link for %s: %s", email, build_link("/verify-email", token))

    def send_password_reset(self, email: str, token: str) -> None:
        logger.info("Password reset link for %s: %s", email, build_link("/reset-password", token))


def get_mailer() -> Mailer:
    # Failing is safer than writing live account links to production logs.
    if get_settings().environment is Environment.PRODUCTION:
        raise RuntimeError("No production email provider is configured")
    return ConsoleMailer()