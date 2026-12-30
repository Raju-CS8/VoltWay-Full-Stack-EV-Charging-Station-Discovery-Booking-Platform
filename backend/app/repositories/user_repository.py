"""Database access for user accounts."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.user import User


class UserRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, user_id: int) -> User | None:
        return self._session.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        # lower() on both sides matches the uq_users_email_lower index.
        statement = select(User).where(func.lower(User.email) == func.lower(email))
        return self._session.scalar(statement)

    def add(self, user: User) -> User:
        """Insert without committing; flush assigns the id.

        Raises IntegrityError if the email is already registered.
        """
        self._session.add(user)
        self._session.flush()
        return user