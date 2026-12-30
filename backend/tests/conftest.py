"""Shared fixtures. Tests run against '<database name>_test', never the real database."""

import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import make_url, text

from app.config import get_settings

BACKEND_DIR = Path(__file__).resolve().parents[1]

# Point the app at the test database before any engine or app is created.
_url = make_url(str(get_settings().database_url))
os.environ["DATABASE_URL"] = _url.set(database=f"{_url.database}_test").render_as_string(
    hide_password=False
)
os.environ["ENVIRONMENT"] = "test"
os.environ["COOKIE_SECURE"] = "false"
get_settings.cache_clear()

from app.database import get_engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.base import Base  # noqa: E402
from app.services.mailer import get_mailer  # noqa: E402


class RecordingMailer:
    """Keeps tokens in memory so tests can follow the emailed links."""

    def __init__(self) -> None:
        self.verification: dict[str, str] = {}
        self.password_reset: dict[str, str] = {}

    def send_verification(self, email: str, token: str) -> None:
        self.verification[email] = token

    def send_password_reset(self, email: str, token: str) -> None:
        self.password_reset[email] = token


@pytest.fixture(scope="session", autouse=True)
def migrated_database() -> None:
    """Build the schema with the real migrations, so they are tested too."""
    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")


@pytest.fixture(autouse=True)
def clean_tables(migrated_database: None) -> None:
    """Every test starts with empty tables."""
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with get_engine().begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def mailer() -> RecordingMailer:
    return RecordingMailer()


@pytest.fixture
def client(mailer: RecordingMailer):
    app.dependency_overrides[get_mailer] = lambda: mailer
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()