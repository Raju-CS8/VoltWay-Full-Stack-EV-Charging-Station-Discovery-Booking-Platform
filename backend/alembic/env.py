"""Alembic environment: uses the application's own settings and models."""

from logging.config import fileConfig

from alembic import context

from app.config import get_settings
from app.database import get_engine
from app.models import (  # noqa: F401  (registers the tables)
    audit_log,
    booking,
    charger,
    charging,
    fault_report,
    login_attempt,
    notification,
    station,
    token,
    user,
)
from app.models.base import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Emit SQL without connecting to the database."""
    context.configure(
        url=str(get_settings().database_url),
        target_metadata=target_metadata,
        literal_binds=True,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations over a live connection."""
    with get_engine().connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()



