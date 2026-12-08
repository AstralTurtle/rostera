"""In-memory faculty location reference for open attendance sessions.

Keyed by str(session_id), like helpers.codes.session_codes. The DB row in
attendance_sessions is the source of truth for whether a session is open;
this is just a cache. Lost on restart until the faculty client refreshes it.
"""
from dataclasses import dataclass

from backend.helpers.codes import drop_session_codes


@dataclass(frozen=True)
class Location:
    latitude: float
    longitude: float
    accuracy: float | None = None


session_locations: dict[str, Location] = {}


def set_session_location(session_id: str, location: Location) -> None:
    session_locations[session_id] = location


def get_session_location(session_id: str) -> Location | None:
    return session_locations.get(session_id)


def close_session_state(session_id: str) -> None:
    """Drop the cached code(s) and location once a session is closed."""
    drop_session_codes(session_id)
    session_locations.pop(session_id, None)
