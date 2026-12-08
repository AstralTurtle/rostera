"""Password hashing utilities for licensing administrators."""

import jwt

from pwdlib import PasswordHash

ALGORITHM = "HS256"

password_hash = PasswordHash.recommended()

# Used to make unknown-email login attempts take a similar amount of time.
DUMMY_HASH = password_hash.hash("dummy-password-for-timing")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)
