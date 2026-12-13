"""The instructor's location for an open session: the geofence reference (#7).

Starting a session can record one (routers/faculty.py). These routes set it
later, e.g. when the first try failed or the backend restarted and lost it,
and say whether the session has one.
"""
from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from backend.db import Conn
from backend.helpers.locations import (
    Location,
    get_session_location,
    set_session_location,
)
from backend.routers.faculty import StaffDep

router = APIRouter(
    prefix="/classes/{class_id}/sessions/{session_id}/location",
    tags=["locations"],
)


class LocationIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)


class LocationStatus(BaseModel):
    recorded: bool
    accuracy: float | None


def _require_open(conn: Conn, class_id: int, session_id: int) -> None:
    row = conn.execute(
        "SELECT session_status FROM attendance_sessions "
        "WHERE session_id = %s AND class_id = %s",
        (session_id, class_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Session not found")
    if row["session_status"] != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Session is closed")


@router.put("", status_code=status.HTTP_204_NO_CONTENT)
def set_location(
    session_id: int, body: LocationIn, member: StaffDep, conn: Conn
) -> Response:
    """Record (or replace) the instructor's location for an open session."""
    _require_open(conn, member.class_id, session_id)
    set_session_location(
        str(session_id), Location(body.latitude, body.longitude, body.accuracy)
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("")
def location_status(session_id: int, member: StaffDep, conn: Conn) -> LocationStatus:
    """Whether the open session has a location (so the page knows to retry)."""
    _require_open(conn, member.class_id, session_id)
    location = get_session_location(str(session_id))
    return LocationStatus(
        recorded=location is not None,
        accuracy=location.accuracy if location else None,
    )
