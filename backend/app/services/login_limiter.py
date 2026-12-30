"""Fixed-window limit on login attempts, counted in PostgreSQL."""

from datetime import timedelta

from sqlalchemy import case, delete, func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import security
from app.models.login_attempt import LoginAttempt


class LoginLimiter:
    def __init__(self, session: Session, max_attempts: int, window: timedelta) -> None:
        self._session = session
        self._max_attempts = max_attempts
        self._window = window

    def allow(self, key: str) -> bool:
        """Record one attempt and say whether it is within the limit."""
        new_row = insert(LoginAttempt).values(
            key_hash=security.hash_token(key),
            attempts=1,
            window_ends_at=func.now() + self._window,
        )
        expired = LoginAttempt.window_ends_at <= func.now()
        statement = new_row.on_conflict_do_update(
            index_elements=[LoginAttempt.key_hash],
            set_={
                "attempts": case((expired, 1), else_=LoginAttempt.attempts + 1),
                "window_ends_at": case(
                    (expired, new_row.excluded.window_ends_at),
                    else_=LoginAttempt.window_ends_at,
                ),
            },
        ).returning(LoginAttempt.attempts)

        attempts = self._session.execute(statement).scalar_one()
        # Commit now, so a failed login cannot roll the count back.
        self._session.commit()
        return attempts <= self._max_attempts

    def reset(self, key: str) -> None:
        """Clear the count after a successful login."""
        self._session.execute(
            delete(LoginAttempt).where(
                LoginAttempt.key_hash == security.hash_token(key)
            )
        )
        self._session.commit()