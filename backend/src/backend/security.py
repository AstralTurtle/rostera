"""Password hashing (argon2 via pwdlib) and JWT access tokens (PyJWT)."""
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from backend.config import get_settings

ALGORITHM = "HS256"

password_hash = PasswordHash.recommended()

# Verified against when the email doesn't exist, so a wrong email takes
# about as long as a wrong password and response times don't reveal
# which emails are registered.
DUMMY_HASH = password_hash.hash("dummy-password-for-timing")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


def create_access_token(user_id: int) -> str:
    settings = get_settings()
    expires = datetime.now(UTC) + timedelta(minutes=settings.jwt_expire_minutes)
    payload = {"sub": str(user_id), "exp": expires}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def decode_access_token(token: str) -> int | None:
    """Return the user id in the token, or None if it is invalid or expired."""
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
        return int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None
