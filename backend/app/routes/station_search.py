"""Public map search."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.repositories.station_search_repository import StationSearchRepository
from app.schemas.station_search import MapSearch, StationSummary

router = APIRouter(prefix="/stations", tags=["stations"])


@router.get("")
def search_stations(
    filters: Annotated[MapSearch, Query()],
    db: Annotated[Session, Depends(get_db)],
) -> list[StationSummary]:
    """Approved stations inside the visible map area."""
    return StationSearchRepository(db).search(filters)