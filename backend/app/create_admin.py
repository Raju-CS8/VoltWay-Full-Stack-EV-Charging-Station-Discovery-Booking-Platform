"""Create an admin account from the command line: python -m app.create_admin"""

from datetime import datetime, timezone
from getpass import getpass

from pydantic import EmailStr, TypeAdapter, ValidationError

from app import security
from app.database import get_session_factory
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository


def main() -> None:
    name = input("Name: ").strip()
    email = input("Email: ").strip()
    password = getpass("Password (8 or more characters, hidden): ")

    try:
        TypeAdapter(EmailStr).validate_python(email)
    except ValidationError:
        raise SystemExit("That email address is not valid.")
    if not name or len(name) > 100:
        raise SystemExit("Name must be 1 to 100 characters.")
    if not 8 <= len(password) <= 128:
        raise SystemExit("Password must be 8 to 128 characters.")
    if password != getpass("Confirm password: "):
        raise SystemExit("Passwords do not match.")

    with get_session_factory()() as session:
        users = UserRepository(session)
        if users.get_by_email(email):
            raise SystemExit("An account with this email already exists.")
        users.add(
            User(
                name=name,
                email=email,
                password_hash=security.hash_password(password),
                role=UserRole.ADMIN,
                verified=True,
                terms_accepted_at=datetime.now(timezone.utc),
            )
        )
        session.commit()
    print("Admin account created.")


if __name__ == "__main__":
    main()