"""The login endpoint stops repeated attempts."""

from test_auth import create_verified_user, login

from app.config import get_settings


def fail_login(client, times):
    return [login(client, password="WrongPass999").status_code for _ in range(times)]


def test_login_is_blocked_after_the_limit(client, mailer):
    create_verified_user(client, mailer)
    limit = get_settings().login_max_attempts

    assert fail_login(client, limit) == [401] * limit

    # Even the correct password is refused once the limit is used up.
    assert login(client).status_code == 429


def test_successful_login_clears_the_count(client, mailer):
    create_verified_user(client, mailer)
    almost = get_settings().login_max_attempts - 1

    fail_login(client, almost)
    assert login(client).status_code == 200

    assert fail_login(client, almost) == [401] * almost
    assert login(client).status_code == 200