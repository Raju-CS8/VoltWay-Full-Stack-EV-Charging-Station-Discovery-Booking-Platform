"""Charger fault reports: drivers create them, station owners resolve them."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_role
from app.models.charger import Charger
from app.models.fault_report import FaultReport
from app.models.notification import Notification, NotificationKind
from app.models.station import Station, StationApproval
from app.models.user import User, UserRole

OPEN_REPORT_INDEX = "uq_fault_reports_open"

router = APIRouter(tags=["faults"])
Db = Annotated[Session, Depends(get_db)]
Driver = Annotated[User, Depends(require_role(UserRole.DRIVER))]
Owner = Annotated[User, Depends(require_role(UserRole.OWNER))]


class ReportRequest(BaseModel):
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=5, max_length=500)
    ]


class ReportResponse(BaseModel):
    id: int
    station_name: str
    charger_label: str
    description: str
    created_at: datetime
    resolved_at: datetime | None

    @classmethod
    def from_report(cls, report: FaultReport) -> "ReportResponse":
        return cls(
            id=report.id,
            station_name=report.charger.station.name,
            charger_label=report.charger.label,
            description=report.description,
            created_at=report.created_at,
            resolved_at=report.resolved_at,
        )


@router.post("/chargers/{charger_id}/reports", status_code=status.HTTP_201_CREATED)
def report_fault(
    charger_id: int, data: ReportRequest, driver: Driver, db: Db
) -> ReportResponse:
    charger = db.get(Charger, charger_id)
    if charger is None or charger.station.approval is not StationApproval.APPROVED:
        raise HTTPException(404, "Charger not found.")
    report = FaultReport(
        charger_id=charger.id, reporter_id=driver.id, description=data.description
    )
    db.add(report)
    db.add(
        Notification(
            user_id=charger.station.owner_id,
            kind=NotificationKind.CHARGER_FAULT,
            message=f"Problem reported: {charger.station.name}, {charger.label}.",
        )
    )
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if error.orig.diag.constraint_name == OPEN_REPORT_INDEX:
            raise HTTPException(409, "You already reported this charger.") from error
        raise
    return ReportResponse.from_report(report)


def _owned_reports(owner: User):
    return (
        select(FaultReport)
        .join(Charger, Charger.id == FaultReport.charger_id)
        .join(Station, Station.id == Charger.station_id)
        .where(Station.owner_id == owner.id)
    )


@router.get("/owner/reports")
def open_reports(owner: Owner, db: Db) -> list[ReportResponse]:
    statement = (
        _owned_reports(owner)
        .where(FaultReport.resolved_at.is_(None))
        .order_by(FaultReport.created_at)
    )
    return [ReportResponse.from_report(report) for report in db.scalars(statement)]


@router.post("/owner/reports/{report_id}/resolve")
def resolve_report(report_id: int, owner: Owner, db: Db) -> ReportResponse:
    report = db.scalar(_owned_reports(owner).where(FaultReport.id == report_id))
    if report is None:
        raise HTTPException(404, "Report not found.")
    if report.resolved_at is None:
        report.resolved_at = datetime.now().astimezone()
        db.commit()
    return ReportResponse.from_report(report)