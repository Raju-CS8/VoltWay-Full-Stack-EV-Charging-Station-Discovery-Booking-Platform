"""create notifications and the triggers that fill them

Revision ID: f1a9c3e5b7d2
Revises: e7b2f4a9c1d3
"""

import sqlalchemy as sa
from alembic import op

revision = "f1a9c3e5b7d2"
down_revision = "e7b2f4a9c1d3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("booking_id", sa.Integer(), nullable=True),
        sa.Column(
            "kind",
            sa.Enum(
                "BOOKING_CONFIRMED",
                "BOOKING_REMINDER",
                "BOOKING_EXPIRED",
                "CHARGER_FAULT",
                "SESSION_ENDED",
                name="notification_kind",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("message", sa.String(length=300), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_notifications_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["booking_id"],
            ["bookings.id"],
            name=op.f("fk_notifications_booking_id_bookings"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
        sa.UniqueConstraint(
            "user_id",
            "booking_id",
            "kind",
            name=op.f("uq_notifications_user_id_booking_id_kind"),
        ),
    )
    op.create_index(
        op.f("ix_notifications_user_id_created_at"),
        "notifications",
        ["user_id", "created_at"],
    )

    op.execute(
        """
        CREATE FUNCTION create_booking_notification() RETURNS trigger AS $$
        DECLARE
            alert_kind text;
            alert_text text;
            place text;
        BEGIN
            IF TG_OP = 'UPDATE' AND OLD.status = NEW.status THEN
                RETURN NULL;
            END IF;

            SELECT s.name || ', ' || c.label INTO place
            FROM chargers c JOIN stations s ON s.id = c.station_id
            WHERE c.id = NEW.charger_id;

            CASE NEW.status
                WHEN 'CONFIRMED' THEN
                    alert_kind := 'BOOKING_CONFIRMED';
                    alert_text := 'Booking ' || NEW.code || ' confirmed at ' || place || '.';
                WHEN 'EXPIRED' THEN
                    alert_kind := 'BOOKING_EXPIRED';
                    alert_text := 'Booking ' || NEW.code || ' expired: no check-in.';
                WHEN 'COMPLETED' THEN
                    alert_kind := 'SESSION_ENDED';
                    alert_text := 'Charging ended at ' || place || '. Your receipt is ready.';
                WHEN 'FAILED' THEN
                    alert_kind := 'CHARGER_FAULT';
                    alert_text := 'Charger fault at ' || place || '. Only recorded energy is billed.';
                ELSE
                    RETURN NULL;
            END CASE;

            INSERT INTO notifications (user_id, booking_id, kind, message)
            VALUES (NEW.driver_id, NEW.id, alert_kind, left(alert_text, 300))
            ON CONFLICT DO NOTHING;
            RETURN NULL;
        END $$ LANGUAGE plpgsql
        """
    )
    op.execute(
        """
        CREATE TRIGGER bookings_create_notification
        AFTER INSERT OR UPDATE OF status ON bookings
        FOR EACH ROW EXECUTE FUNCTION create_booking_notification()
        """
    )
    op.execute(
        """
        CREATE FUNCTION notify_new_notification() RETURNS trigger AS $$
        BEGIN
            PERFORM pg_notify('app_events', json_build_object(
                'type', 'notification.new',
                'user_id', NEW.user_id)::text);
            RETURN NULL;
        END $$ LANGUAGE plpgsql
        """
    )
    op.execute(
        """
        CREATE TRIGGER notifications_notify
        AFTER INSERT ON notifications
        FOR EACH ROW EXECUTE FUNCTION notify_new_notification()
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER bookings_create_notification ON bookings")
    op.execute("DROP FUNCTION create_booking_notification()")
    op.drop_table("notifications")
    op.execute("DROP FUNCTION notify_new_notification()")