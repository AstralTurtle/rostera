### Helper functions related to attendence codes
import secrets
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from typing import Literal

CHAR_LIST = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
KEEP = 2

# A code is valid for CODE_TTL. check_code allows GRACE on top, so a student
# who read the code just before it rotated isn't turned away mid-typing.
CODE_TTL = timedelta(seconds=30)
GRACE = timedelta(seconds=15)

session_codes: defaultdict[str, deque[str]] = defaultdict(lambda: deque(maxlen=KEEP))
# When each cached code expires: session_id -> {code: expires_at}.
session_expiry: dict[str, dict[str, datetime]] = {}


def _now() -> datetime:
    return datetime.now(UTC)


def _gen_code() -> str:
    return "".join([secrets.choice(CHAR_LIST) for _ in range(6)])

def add_code_to_session(session_id: str) -> str:
    code = _gen_code()
    codes = session_codes[session_id]
    codes.appendleft(code)
    expiry = session_expiry.setdefault(session_id, {})
    expiry[code] = _now() + CODE_TTL
    # The deque dropped its oldest code if it was full; drop its expiry too.
    for old in set(expiry) - set(codes):
        del expiry[old]
    return code


def current_code(session_id: str) -> tuple[str, datetime]:
    """The session's current code and when it expires.

    Issues a new code if there is none or the current one has expired, so
    whoever shows the code (the faculty page) keeps it fresh by asking again.
    """
    codes = session_codes.get(session_id)
    code = codes[0] if codes else None
    expires_at = session_expiry.get(session_id, {}).get(code) if code else None
    if expires_at is None or _now() >= expires_at:
        code = add_code_to_session(session_id)
        expires_at = session_expiry[session_id][code]
    return code, expires_at


def drop_session_codes(session_id: str) -> None:
    session_codes.pop(session_id, None)
    session_expiry.pop(session_id, None)


def code_status(session_id: str, u_code: str) -> Literal["valid", "wrong", "expired"]: 
    """Classify a submitted code after trimming whitespace and uppercasing it.
    Return "wrong" if no expiry entry for the code, including after eviction or if its absent
    Return "valid" until the grace period ends,
    Return "expired" at or after that boundary while the entry is retained.
    """
    code = u_code.strip().upper()
    expires_at = session_expiry.get(session_id, {}).get(code)

    if expires_at is None or code not in session_codes.get(session_id, ()):
        return "wrong"
    if _now() >= expires_at + GRACE:
        return "expired"
    return "valid"


def check_code(session_id: str, u_code: str) -> bool:
    return code_status(session_id, u_code) == "valid"


def current_code_expiry(session_id: str) -> datetime | None:
    """Return the latest issued code expiry (Student countdown)"""
    codes = session_codes.get(session_id)
    if not codes:
        return None
    return session_expiry.get(session_id, {}).get(codes[0])


if __name__ == "__main__":
    print(_gen_code())