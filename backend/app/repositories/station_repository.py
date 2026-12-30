"""Database access for stations and their chargers. Never commits."""

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.charger import Charger
from app.models.station import Station, StationApproval


class StationRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, station: Station) -> Station:
        self._session.add(station)
        self._session.flush()
        return station

    def get(self, station_id: int) -> Station | None:
        return self._session.get(Station, station_id)

    def get_owned(self, station_id: int, owner_id: int) -> Station | None:
        """Return the station only if this owner holds it."""
        statement = select(Station).where(
            Station.id == station_id, Station.owner_id == owner_id
        )
        return self._session.scalar(statement)

    def list_by_owner(self, owner_id: int) -> list[Station]:
        statement = (
            select(Station).where(Station.owner_id == owner_id).order_by(Station.id)
        )
        return list(self._session.scalars(statement))

    def list_by_approval(self, approval: StationApproval) -> list[Station]:
        """Oldest first, so the longest wait is reviewed first."""
        statement = (
            select(Station)
            .where(Station.approval == approval)
            .order_by(Station.created_at, Station.id)
        )
        return list(self._session.scalars(statement))

    def decide(
        self, station_id: int, approval: StationApproval, reason: str | None = None
    ) -> Station | None:
        """Decide a pending station. Returns None if it is not pending.

        One statement, so two admins cannot both decide the same station.
        """
        statement = (
            update(Station)
            .where(
                Station.id == station_id,
                Station.approval == StationApproval.PENDING,
            )
            .values(approval=approval, rejection_reason=reason)
            .returning(Station)
        )
        return self._session.scalar(statement)

    def add_charger(self, charger: Charger) -> Charger:
        """Raises IntegrityError if the label is already used at this station."""
        self._session.add(charger)
        self._session.flush()
        return charger

    def get_charger(self, station_id: int, charger_id: int) -> Charger | None:
        statement = select(Charger).where(
            Charger.id == charger_id, Charger.station_id == station_id
        )
        return self._session.scalar(statement)

    def list_chargers(self, station_id: int) -> list[Charger]:
        statement = (
            select(Charger)
            .where(Charger.station_id == station_id)
            .order_by(Charger.label)
        )
        return list(self._session.scalars(statement))