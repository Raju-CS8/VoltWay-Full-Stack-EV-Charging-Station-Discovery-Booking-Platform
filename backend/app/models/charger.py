"""Charger model. A charger belongs to one station."""

from datetime import datetime
from decimal import Decimal
from enum import Enum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String
from sqlalchemy import Enum as SqlEnum
from sqlalchemy import UniqueConstraint, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.station import Station


class ConnectorType(str, Enum):
    TYPE2 = "TYPE2"
    CCS2 = "CCS2"
    CHADEMO = "CHADEMO"


class ChargerStatus(str, Enum):
    FREE = "FREE"
    BUSY = "BUSY"
    FAULTY = "FAULTY"
    OFFLINE = "OFFLINE"


class Charger(TimestampMixin, Base):
    __tablename__ = "chargers"
    __table_args__ = (
        UniqueConstraint("station_id", "label"),
        CheckConstraint("power_kw > 0", name="power_positive"),
        CheckConstraint("price_paise_per_kwh >= 0", name="price_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    station_id: Mapped[int] = mapped_column(
        ForeignKey("stations.id", ondelete="CASCADE")
    )
    # What drivers see at the station, for example "Charger 3".
    label: Mapped[str] = mapped_column(String(40))
    connector: Mapped[ConnectorType] = mapped_column(
        SqlEnum(
            ConnectorType,
            name="connector_type",
            native_enum=False,
            create_constraint=True,
            length=20,
        )
    )
    power_kw: Mapped[Decimal] = mapped_column(Numeric(5, 1))
    # Money is kept in whole paise to avoid rounding errors.
    price_paise_per_kwh: Mapped[int]
    # Offline until the charger (or simulator) reports in.
    status: Mapped[ChargerStatus] = mapped_column(
        SqlEnum(
            ChargerStatus,
            name="charger_status",
            native_enum=False,
            create_constraint=True,
            length=20,
        ),
        server_default=ChargerStatus.OFFLINE.value,
    )
    last_heartbeat: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Set by the owner, independently of what the charger reports.
    out_of_service: Mapped[bool] = mapped_column(server_default=false())

    station: Mapped[Station] = relationship(lazy="selectin")

