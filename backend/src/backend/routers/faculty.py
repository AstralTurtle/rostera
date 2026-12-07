from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from psycopg import errors
from pydantic import BaseModel, Field, model_validator

from backend.auth import ClassMember, CurrentUserDep, Role, require_class_role
from backend.db import Conn
from backend.helpers.codes import current_code as issue_code
from backend.helpers.live import class_topic, hub
from backend.helpers.locations import Location, set_session_location

router = APIRouter(tags=["faculty"])

StaffDep = Annotated[ClassMember, Depends(require_class_role("instructor", "ta"))]


class FacultyClass(BaseModel):
    class_id: int
    class_name: str
    section: str
    role: Role
    open_session_id: int | None


class StartSessionIn(BaseModel):
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def lat_lon_together(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude and longitude must be provided together")
        return self


class StartSessionOut(BaseModel):
    session_id: int
    class_id: int
    status: str
    started_at: datetime
    code: str
    expires_at: datetime
    location_recorded: bool


class SessionCode(BaseModel):
    session_id: int
    code: str
    expires_at: datetime


@router.get("/faculty/classes")
def my_classes(user: CurrentUserDep, conn: Conn) -> list[FacultyClass]:
    """Classes the user teaches (instructor or TA), with any open session."""
    rows = conn.execute(
        """
        SELECT c.class_id, c.class_name, c.section, e.role,
               s.session_id AS open_session_id
        FROM enrollment e
        JOIN classes c ON c.class_id = e.class_id
        LEFT JOIN attendance_sessions s
               ON s.class_id = c.class_id AND s.session_status = 'open'
        WHERE e.user_id = %s AND e.role IN ('instructor', 'ta')
        ORDER BY c.class_name, c.section
        """,
        (user.user_id,),
    ).fetchall()
    return [FacultyClass(**r) for r in rows]


@router.post("/classes/{class_id}/sessions", status_code=status.HTTP_201_CREATED)
def start_session(
    member: StaffDep, body: StartSessionIn, conn: Conn
) -> StartSessionOut:
    """Open an attendance session; returns the first code."""
    # The stored procedure (migration 000003) allows one open session per
    # class, even if two requests arrive at the same moment.
    try:
        session_id = conn.execute(
            "CALL start_attendance_session(%s, %s, NULL)",
            (member.class_id, member.user.user_id),
        ).fetchone()["p_session_id"]
    except errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This class already has an open session",
        ) from None

    row = conn.execute(
        "SELECT session_id, started_at, session_status "
        "FROM attendance_sessions WHERE session_id = %s",
        (session_id,),
    ).fetchone()

    key = str(row["session_id"])
    code, expires_at = issue_code(key)
    located = body.latitude is not None and body.longitude is not None
    if located:
        set_session_location(
            key, Location(body.latitude, body.longitude, body.accuracy)
        )

    # Commit first, so students' pages see the session when they refetch.
    conn.commit()
    hub.publish(class_topic(member.class_id))
    return StartSessionOut(
        session_id=row["session_id"],
        class_id=member.class_id,
        status=row["session_status"],
        started_at=row["started_at"],
        code=code,
        expires_at=expires_at,
        location_recorded=located,
    )


@router.get("/classes/{class_id}/sessions/{session_id}/code")
def current_code(session_id: int, member: StaffDep, conn: Conn) -> SessionCode:
    """Current code for an open session and when it expires.

    A new code is issued if the cache was lost or the code has expired, so the
    faculty page keeps the code fresh by asking again at `expires_at`.
    """
    row = conn.execute(
        "SELECT session_status FROM attendance_sessions "
        "WHERE session_id = %s AND class_id = %s",
        (session_id, member.class_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Session not found")
    if row["session_status"] != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Session is closed")

    code, expires_at = issue_code(str(session_id))
    return SessionCode(session_id=session_id, code=code, expires_at=expires_at)
