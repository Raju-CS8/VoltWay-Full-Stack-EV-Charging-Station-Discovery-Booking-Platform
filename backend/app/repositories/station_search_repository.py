"""Read-only map search over approved stations."""

from collections.abc import Sequence

from sqlalchemy import Row, and_, func, or_, select
from sqlalchemy.orm import Session

from app.models.charger import Charger, ChargerStatus
from app.models.station import Station, StationApproval
from app.schemas.station_search import MapSearch

# Protects the server and the browser when the map is zoomed far out.
MAX_RESULTS = 500


class StationSearchRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def search(self, filters: MapSearch) -> Sequence[Row]:
        is_free = and_(
            Charger.status == ChargerStatus.FREE,
            Charger.out_of_service.is_(False),
        )
        charger_conditions = []
        if filters.connector is not None:
            charger_conditions.append(Charger.connector == filters.connector)
        if filters.min_power_kw is not None:
            charger_conditions.append(Charger.power_kw >= filters.min_power_kw)
        if filters.max_price_paise is not None:
            charger_conditions.append(
                Charger.price_paise_per_kwh <= filters.max_price_paise
            )

        total = func.count(Charger.id)
        free = func.count(Charger.id).filter(is_free)

        statement = (
            select(
                Station.id,
                Station.name,
                Station.address,
                Station.latitude,
                Station.longitude,
                Station.opens_at,
                Station.closes_at,
                total.label("total_chargers"),
                free.label("free_chargers"),
                func.min(Charger.price_paise_per_kwh).label("min_price_paise_per_kwh"),
                func.max(Charger.power_kw).label("max_power_kw"),
            )
            # Outer join, so a station with no chargers still appears unfiltered.
            .outerjoin(
                Charger,
                and_(Charger.station_id == Station.id, *charger_conditions),
            )
            .where(
                Station.approval == StationApproval.APPROVED,
                Station.latitude.between(filters.south, filters.north),
                Station.longitude.between(filters.west, filters.east),
            )
            .group_by(Station.id)
            .order_by(Station.id)
            .limit(MAX_RESULTS)
        )

        text = (filters.q or "").strip()
        if text:
            # autoescape treats % and _ in the search box as ordinary characters.
            statement = statement.where(
                or_(
                    Station.name.icontains(text, autoescape=True),
                    Station.address.icontains(text, autoescape=True),
                )
            )
        if charger_conditions:
            statement = statement.having(total > 0)
        if filters.available_only:
            statement = statement.having(free > 0)

        return self._session.execute(statement).all()