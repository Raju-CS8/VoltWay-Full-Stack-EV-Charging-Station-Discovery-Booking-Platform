"""create bookings with a no-overlap constraint

Revision ID: a1f3c9d7e5b2
Revises: b31062c40faf
"""

import sqlalchemy as sa
from alembic import op

revision = "a1f3c9d7e5b2"
down_revision = "b31062c40faf"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Lets a GiST index compare the integer charger id for equality.
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")

    op.create_table(
        "bookings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("code", sa.String(length=12), nullable=False),
        sa.Column("driver_id", sa.Integer(), nullable=False),
        sa.Column("charger_id", sa.Integer(), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "status",
            sa.Enum(
                "CONFIRMED",
                "ACTIVE",
                "COMPLETED",
                "CANCELLED",
                "EXPIRED", "FAILED",
                name="booking_status",
                native_enum=False,
                create_constraint=True,
                length=20,
            ),
            server_default="CONFIRMED",
            nullable=False,
        ),
        sa.Column("price_paise_per_kwh", sa.Integer(), nullable=False), sa.Column("idempotency_key", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("end_at > start_at", name=op.f("ck_bookings_ends_after_start")),
        sa.ForeignKeyConstraint(
            ["charger_id"],
            ["chargers.id"],
            name=op.f("fk_bookings_charger_id_chargers"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["driver_id"],
            ["users.id"],
            name=op.f("fk_bookings_driver_id_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_bookings")),
        sa.UniqueConstraint("code", name=op.f("uq_bookings_code")), sa.UniqueConstraint("driver_id", "idempotency_key", name=op.f("uq_bookings_driver_id_idempotency_key")),
    )
    op.create_index(op.f("ix_bookings_driver_id_status"), "bookings", ["driver_id", "status"])
    op.create_index(op.f("ix_bookings_charger_id_start_at"), "bookings", ["charger_id", "start_at"])

    op.execute(
        """
        ALTER TABLE bookings
        ADD CONSTRAINT ex_bookings_no_overlap
        EXCLUDE USING gist (
            charger_id WITH =,
            tstzrange(start_at, end_at) WITH &&
        )
        WHERE (status IN ('CONFIRMED', 'ACTIVE'))
        """
    )


def downgrade() -> None:
    op.drop_table("bookings")
