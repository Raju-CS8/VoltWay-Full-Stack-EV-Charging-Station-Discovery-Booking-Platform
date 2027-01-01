"""The signed-in user's notifications, and the booking reminder job."""

from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import CurrentUser
from app.models.booking import Booking, BookingStatus
from app.models.notification import Notification, NotificationKind

REMINDER_LEAD = timedelta(minutes=15)
PAGE_SIZE = 50

router = APIRouter(prefix="/notifications", tags=["notifications"])
Db = Annotated[Session, Depends(get_db)]


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_id: int | None
    kind: NotificationKind
    message: str
    read_at: datetime | None
    created_at: datetime


class NotificationList(BaseModel):
    unread: int
    items: list[NotificationResponse]


def create_reminders(session: Session) -> None:
    """One reminder for each booking that starts soon. Does not commit."""
    now = datetime.now(timezone.utc)
    upcoming = select(Booking).where(
        Booking.status == BookingStatus.CONFIRMED,
        Booking.start_at > now,
        Booking.start_at <= now + REMINDER_LEAD,
    )
    for booking in session.scalars(upcoming):
        session.execute(
            insert(Notification)
            .values(
                user_id=booking.driver_id,
                booking_id=booking.id,
                kind=NotificationKind.BOOKING_REMINDER,
                message=f"Booking {booking.code} starts soon at {booking.station_name}.",
            )
            # The unique constraint stops a second reminder.
            .on_conflict_do_nothing()
        )


@router.get("")
def list_notifications(user: CurrentUser, db: Db) -> NotificationList:
    mine = Notification.user_id == user.id
    unread = db.scalar(
        select(func.count(Notification.id)).where(mine, Notification.read_at.is_(None))
    )
    items = db.scalars(
        select(Notification)
        .where(mine)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(PAGE_SIZE)
    )
    return NotificationList(unread=unread, items=list(items))


@router.post("/read-all", status_code=status.HTTP_204_NO_CONTENT)
def mark_all_read(user: CurrentUser, db: Db) -> None:
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=func.now())
    )
    db.commit()