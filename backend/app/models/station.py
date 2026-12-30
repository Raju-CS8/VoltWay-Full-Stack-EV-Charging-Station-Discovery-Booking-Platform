"""Charging station model."""

from datetime import time
from enum import Enum

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Time
from sqlalchemy import Enum as SqlEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class StationApproval(str, Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class Station(TimestampMixin, Base):
    __tablename__ = "stations"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="latitude_range"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="longitude_range"),
        # A rejected station always has a reason, and no other station has one.
        CheckConstraint(
            "(approval = 'REJECTED') = (rejection_reason IS NOT NULL)",
            name="rejection_reason_matches_approval",
        ),
        # Serves the map query: approved stations inside the visible area.
        Index(None, "approval", "latitude", "longitude"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    name: Mapped[str] = mapped_column(String(120))
    address: Mapped[str] = mapped_column(String(300))
    latitude: Mapped[float]
    longitude: Mapped[float]
    # Local time at the station. Equal values mean open 24 hours.
    opens_at: Mapped[time] = mapped_column(Time)
    closes_at: Mapped[time] = mapped_column(Time)
    approval: Mapped[StationApproval] = mapped_column(
        SqlEnum(
            StationApproval,
            name="station_approval",
            native_enum=False,
            create_constraint=True,
            length=20,
        ),
        server_default=StationApproval.PENDING.value,
    )
    rejection_reason: Mapped[str | None] = mapped_column(String(500))