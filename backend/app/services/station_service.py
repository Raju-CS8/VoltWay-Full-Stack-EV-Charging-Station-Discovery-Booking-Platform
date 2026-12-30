"""Station rules: ownership, approval and chargers."""

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.audit_log import AuditAction, AuditLog
from app.models.charger import Charger
from app.models.station import Station, StationApproval
from app.models.user import User, UserRole
from app.repositories.station_repository import StationRepository
from app.schemas.station import ChargerInput, StationInput

LABEL_UNIQUE_CONSTRAINT = "uq_chargers_station_id_label"
# Changing where a station is means an admin has to check it again.
REVIEWED_FIELDS = ("address", "latitude", "longitude")


class StationError(Exception):
    code: str
    message: str


class StationNotFound(StationError):
    code = "STATION_NOT_FOUND"
    message = "Station not found."


class ChargerNotFound(StationError):
    code = "CHARGER_NOT_FOUND"
    message = "Charger not found."


class StationNotPending(StationError):
    code = "STATION_NOT_PENDING"
    message = "This station has already been reviewed."


class ChargerLabelTaken(StationError):
    code = "CHARGER_LABEL_TAKEN"
    message = "This station already has a charger with that label."


class StationService:
    def __init__(self, session: Session) -> None:
        self._session = session
        self._stations = StationRepository(session)

    def create_station(self, owner: User, data: StationInput) -> Station:
        station = self._stations.add(Station(owner_id=owner.id, **data.model_dump()))
        self._session.commit()
        return station

    def update_station(self, owner: User, station_id: int, data: StationInput) -> Station:
        station = self._owned(owner, station_id)
        moved = any(getattr(station, f) != getattr(data, f) for f in REVIEWED_FIELDS)
        # Editing a rejected station resubmits it.
        if moved or station.approval is StationApproval.REJECTED:
            station.approval = StationApproval.PENDING
            station.rejection_reason = None
        for field, value in data.model_dump().items():
            setattr(station, field, value)
        self._session.commit()
        return station

    def list_owned(self, owner_id: int) -> list[Station]:
        return self._stations.list_by_owner(owner_id)

    def list_pending(self) -> list[Station]:
        return self._stations.list_by_approval(StationApproval.PENDING)

    def approve(self, admin: User, station_id: int) -> Station:
        return self._decide(
            admin, station_id, StationApproval.APPROVED, AuditAction.STATION_APPROVED
        )

    def reject(self, admin: User, station_id: int, reason: str) -> Station:
        return self._decide(
            admin,
            station_id,
            StationApproval.REJECTED,
            AuditAction.STATION_REJECTED,
            reason,
        )

    def get_visible(self, station_id: int, viewer: User | None) -> Station:
        """Unapproved stations are visible only to their owner and admins."""
        station = self._stations.get(station_id)
        if station is None:
            raise StationNotFound
        if station.approval is StationApproval.APPROVED:
            return station
        if viewer and (viewer.role is UserRole.ADMIN or viewer.id == station.owner_id):
            return station
        raise StationNotFound

    def chargers_of(self, station: Station) -> list[Charger]:
        return self._stations.list_chargers(station.id)

    def add_charger(self, owner: User, station_id: int, data: ChargerInput) -> Charger:
        station = self._owned(owner, station_id)
        charger = Charger(station_id=station.id, **data.model_dump())
        try:
            self._stations.add_charger(charger)
            self._session.commit()
        except IntegrityError as error:
            self._raise_label_conflict(error)
        return charger

    def update_charger(
        self, owner: User, station_id: int, charger_id: int, data: ChargerInput
    ) -> Charger:
        station = self._owned(owner, station_id)
        charger = self._stations.get_charger(station.id, charger_id)
        if charger is None:
            raise ChargerNotFound
        for field, value in data.model_dump().items():
            setattr(charger, field, value)
        try:
            self._session.commit()
        except IntegrityError as error:
            self._raise_label_conflict(error)
        return charger

    def _owned(self, owner: User, station_id: int) -> Station:
        # Someone else's station looks the same as a missing one.
        station = self._stations.get_owned(station_id, owner.id)
        if station is None:
            raise StationNotFound
        return station

    def _decide(
        self,
        admin: User,
        station_id: int,
        approval: StationApproval,
        action: AuditAction,
        reason: str | None = None,
    ) -> Station:
        station = self._stations.decide(station_id, approval, reason)
        if station is None:
            if self._stations.get(station_id) is None:
                raise StationNotFound
            raise StationNotPending
        self._session.add(
            AuditLog(
                admin_id=admin.id, action=action, target_id=station.id, detail=reason
            )
        )
        self._session.commit()
        return station

    def _raise_label_conflict(self, error: IntegrityError) -> None:
        self._session.rollback()
        if error.orig.diag.constraint_name == LABEL_UNIQUE_CONSTRAINT:
            raise ChargerLabelTaken from error
        raise error