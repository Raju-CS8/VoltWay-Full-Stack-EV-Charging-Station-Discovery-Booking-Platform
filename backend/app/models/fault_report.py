"""A driver's report that something is wrong with a charger."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.charger import Charger


class FaultReport(Base):
    __tablename__ = "fault_reports"
    __table_args__ = (
        # One open report per driver and charger, to stop repeats.
        Index(
            "uq_fault_reports_open",
            "charger_id",
            "reporter_id",
            unique=True,
            postgresql_where=text("resolved_at IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    charger_id: Mapped[int] = mapped_column(
        ForeignKey("chargers.id", ondelete="CASCADE"), index=True
    )
    reporter_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE")
    )
    description: Mapped[str] = mapped_column(String(500))
    # Empty while the report is open.
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    charger: Mapped[Charger] = relationship(lazy="selectin")