"""Application settings, validated once at startup."""

from enum import Enum
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic import AnyHttpUrl, Field, PositiveInt, PostgresDsn, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Environment(str, Enum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = Field(min_length=1)
    environment: Environment

    database_url: PostgresDsn

    jwt_secret_key: SecretStr = Field(min_length=32)
    access_token_ttl_minutes: PositiveInt
    refresh_token_ttl_days: PositiveInt
    verify_token_ttl_hours: PositiveInt
    reset_token_ttl_minutes: PositiveInt

    login_max_attempts: PositiveInt
    login_window_minutes: PositiveInt

    booking_slot_minutes: int = Field(gt=0, le=60)
    booking_max_slots: PositiveInt
    booking_max_upcoming: PositiveInt
    booking_advance_days: PositiveInt
    booking_checkin_window_minutes: PositiveInt
    # Station opening hours are local times in this zone.
    station_timezone: ZoneInfo

    # Shared secret that chargers send with every message.
    device_key: SecretStr = Field(min_length=32)
    charger_timeout_seconds: PositiveInt

    frontend_origin: AnyHttpUrl
    cookie_secure: bool

    @field_validator("database_url", mode="before")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        # Hosting providers give "postgresql://", which would select another driver.
        return value.replace("postgresql://", "postgresql+psycopg://", 1)

    @model_validator(mode="after")
    def require_secure_cookie_in_production(self) -> "Settings":
        if self.environment is Environment.PRODUCTION and not self.cookie_secure:
            raise ValueError("COOKIE_SECURE must be true in production")
        return self


@lru_cache
def get_settings() -> Settings:
    """Return the cached settings; usable as a FastAPI dependency."""
    return Settings()

