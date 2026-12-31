"""announce charger, booking and session changes

Revision ID: e7b2f4a9c1d3
Revises: c4e8a1b6d2f9
"""

from alembic import op

revision = "e7b2f4a9c1d3"
down_revision = "c4e8a1b6d2f9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Messages carry ids only. Screens then fetch details through the API,
    # where access is checked. "user_id" limits who receives a private event.
    op.execute(
        """
        CREATE FUNCTION notify_charger_change() RETURNS trigger AS $$
        BEGIN
            PERFORM pg_notify('app_events', json_build_object(
                'type', 'charger.status',
                'charger_id', NEW.id,
                'station_id', NEW.station_id)::text);
            RETURN NULL;
        END $$ LANGUAGE plpgsql
        """
    )
    op.execute(
        """
        CREATE TRIGGER chargers_notify
        AFTER UPDATE OF status, out_of_service ON chargers
        FOR EACH ROW
        WHEN (OLD.status IS DISTINCT FROM NEW.status
              OR OLD.out_of_service IS DISTINCT FROM NEW.out_of_service)
        EXECUTE FUNCTION notify_charger_change()
        """
    )
    op.execute(
        """
        CREATE FUNCTION notify_booking_change() RETURNS trigger AS $$
        BEGIN
            PERFORM pg_notify('app_events', json_build_object(
                'type', 'booking.updated',
                'booking_id', NEW.id,
                'user_id', NEW.driver_id)::text);
            RETURN NULL;
        END $$ LANGUAGE plpgsql
        """
    )
    op.execute(
        """
        CREATE TRIGGER bookings_notify
        AFTER INSERT OR UPDATE OF status ON bookings
        FOR EACH ROW EXECUTE FUNCTION notify_booking_change()
        """
    )
    op.execute(
        """
        CREATE FUNCTION notify_session_change() RETURNS trigger AS $$
        BEGIN
            PERFORM pg_notify('app_events', json_build_object(
                'type', 'session.reading',
                'booking_id', NEW.booking_id,
                'user_id', (SELECT driver_id FROM bookings WHERE id = NEW.booking_id)
            )::text);
            RETURN NULL;
        END $$ LANGUAGE plpgsql
        """
    )
    op.execute(
        """
        CREATE TRIGGER sessions_notify
        AFTER INSERT OR UPDATE ON sessions
        FOR EACH ROW EXECUTE FUNCTION notify_session_change()
        """
    )


def downgrade() -> None:
    for table, name in (
        ("chargers", "charger"),
        ("bookings", "booking"),
        ("sessions", "session"),
    ):
        op.execute(f"DROP TRIGGER {table}_notify ON {table}")
        op.execute(f"DROP FUNCTION notify_{name}_change()")