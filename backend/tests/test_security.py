from datetime import UTC, datetime, timedelta

import jwt

from backend.security import (
    ALGORITHM,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_hash_and_verify():
    hashed = hash_password("hunter2")
    assert hashed != "hunter2"
    assert verify_password("hunter2", hashed)
    assert not verify_password("wrong", hashed)


def test_token_round_trip():
    assert decode_access_token(create_access_token(42)) == 42


def test_expired_token_is_rejected():
    token = jwt.encode(
        {"sub": "42", "exp": datetime.now(UTC) - timedelta(seconds=1)},
        "test-secret-at-least-32-bytes-long!!",
        algorithm=ALGORITHM,
    )
    assert decode_access_token(token) is None


def test_token_signed_with_other_secret_is_rejected():
    token = jwt.encode(
        {"sub": "42", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        "someone-elses-secret-also-32-bytes-long",
        algorithm=ALGORITHM,
    )
    assert decode_access_token(token) is None


def test_token_without_expiry_is_rejected():
    token = jwt.encode({"sub": "42"}, "test-secret-at-least-32-bytes-long!!", algorithm=ALGORITHM)
    assert decode_access_token(token) is None


def test_garbage_token_is_rejected():
    assert decode_access_token("not-a-jwt") is None
