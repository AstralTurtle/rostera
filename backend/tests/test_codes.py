"""Attendance code expiry and rotation. No database needed."""
from datetime import UTC, datetime, timedelta

import pytest

from backend.helpers import codes
from backend.helpers.codes import (
    CODE_TTL,
    GRACE,
    add_code_to_session,
    check_code,
    current_code,
    drop_session_codes,
)

START = datetime(2026, 1, 1, 9, 0, tzinfo=UTC)


@pytest.fixture
def clock(monkeypatch):
    """A controllable clock; tests move it with clock.advance(...)."""

    class Clock:
        now = START

        def advance(self, delta: timedelta) -> None:
            self.now += delta

    c = Clock()
    monkeypatch.setattr(codes, "_now", lambda: c.now)
    yield c
    drop_session_codes("s")


def test_new_code_expires_after_ttl(clock):
    code, expires_at = current_code("s")
    assert expires_at == START + CODE_TTL
    assert check_code("s", code)


def test_same_code_until_it_expires(clock):
    code, _ = current_code("s")
    clock.advance(CODE_TTL - timedelta(seconds=1))
    assert current_code("s")[0] == code


def test_rotates_once_expired(clock):
    old, _ = current_code("s")
    clock.advance(CODE_TTL)
    new, expires_at = current_code("s")
    assert new != old
    assert expires_at == clock.now + CODE_TTL


def test_expired_code_rejected_after_grace(clock):
    code, _ = current_code("s")
    clock.advance(CODE_TTL + GRACE - timedelta(seconds=1))
    assert check_code("s", code)
    clock.advance(timedelta(seconds=1))
    assert not check_code("s", code)


def test_old_code_still_accepted_just_after_rotation(clock):
    old, _ = current_code("s")
    clock.advance(CODE_TTL)
    new, _ = current_code("s")
    assert check_code("s", old)
    assert check_code("s", new)


def test_expiry_entries_follow_the_deque(clock):
    for _ in range(codes.KEEP + 3):
        add_code_to_session("s")
    assert set(codes.session_expiry["s"]) == set(codes.session_codes["s"])


def test_drop_session_codes_clears_both(clock):
    current_code("s")
    drop_session_codes("s")
    assert "s" not in codes.session_codes
    assert "s" not in codes.session_expiry


def test_code_status_distinguishes_wrong_from_expired(clock):
    code, _ = current_code("s")

    assert codes.code_status("s", "??????") == "wrong"
    clock.advance(CODE_TTL)
    assert codes.code_status("s", code) == "valid"
    clock.advance(GRACE)
    assert codes.code_status("s", code) == "expired"
