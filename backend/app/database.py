"""Database engine and request-scoped sessions."""

from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings


@lru_cache
def get_engine() -> Engine:
    """Return the process-wide engine, which owns the connection pool."""
    return create_engine(
        str(get_settings().database_url),
        pool_pre_ping=True,  # replace connections the server has dropped
        connect_args={"options": "-c timezone=UTC"},
    )


@lru_cache
def get_session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """FastAPI dependency: one session per request.

    Services commit explicitly. Closing the session rolls back anything
    left uncommitted, including after an exception.
    """
    with get_session_factory()() as session:
        yield session