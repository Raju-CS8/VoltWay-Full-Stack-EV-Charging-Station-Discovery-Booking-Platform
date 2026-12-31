"""create charging sessions and meter readings

Revision ID: c4e8a1b6d2f9
Revises: a1f3c9d7e5b2
"""

import sqlalchemy as sa
from alembic import op

revision = "c4e8a1b6d2f9"
down_revision = "a1f3c9d7e5b2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sessions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("booking_id", sa.Integer(), nullable=False),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("energy_wh", sa.Integer(), server_default="0", nullable=False),
        sa.Column("cost_paise", sa.Integer(), server_default="0", nullable=False),
        sa.CheckConstraint("energy_wh >= 0", name=op.f("ck_sessions_energy_not_negative")),
        sa.CheckConstraint("cost_paise >= 0", name=op.f("ck_sessions_cost_not_negative")),
        sa.ForeignKeyConstraint(
            ["booking_id"],
            ["bookings.id"],
            name=op.f("fk_sessions_booking_id_bookings"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_sessions")),
        sa.UniqueConstraint("booking_id", name=op.f("uq_sessions_booking_id")),
    )
    op.create_table(
        "meter_readings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("session_id", sa.Integer(), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("energy_wh", sa.Integer(), nullable=False),
        sa.Column(
            "received_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "energy_wh >= 0", name=op.f("ck_meter_readings_energy_not_negative")
        ),
        sa.ForeignKeyConstraint(
            ["session_id"],
            ["sessions.id"],
            name=op.f("fk_meter_readings_session_id_sessions"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meter_readings")),
        sa.UniqueConstraint(
            "session_id", "sequence", name=op.f("uq_meter_readings_session_id_sequence")
        ),
    )


def downgrade() -> None:
    op.drop_table("meter_readings")
    op.drop_table("sessions")