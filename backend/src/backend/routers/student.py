from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import Annotated
from datetime import datetime

from backend.auth import CurrentUserDep, ClassMember, require_class_role
from backend.db import Conn
from backend.helpers.codes import code_status, current_code_expiry
from backend.helpers.geofence import geofence_flag
from backend.helpers.live import hub, session_topic
from backend.helpers.locations import Location
from backend.routers.locations import LocationIn

router = APIRouter(tags=["student"])

class StudentClass(BaseModel):
    class_id: int
    class_name: str
    section: str
    open_session_id: int | None


@router.get("/student/classes")
def my_classes(user: CurrentUserDep, conn: Conn) -> list[StudentClass]:
    rows = conn.execute(
        """
        SELECT c.class_id, c.class_name, c.section, s.session_id AS open_session_id
        FROM enrollment e
        JOIN classes c on c.class_id = e.class_id
        LEFT JOIN attendance_sessions s ON
        s.class_id = c.class_id AND s.session_status = 'open'
        WHERE e.user_id = %s AND e.role = 'student'
        ORDER BY c.class_name, c.section
        """,
        (user.user_id,),
    ).fetchall()
    return [StudentClass(**row) for row in rows]


StudentDep = Annotated[ClassMember, Depends(require_class_role("student"))]

class CheckInRequest(BaseModel):
    code: str
    location: LocationIn | None = None


class CheckInResult(BaseModel):
    attendance_status: str
    flag_reason: str | None


class CheckInWindow(BaseModel):
    expires_at: datetime | None


@router.post(
    "/classes/{class_id}/sessions/{session_id}/check-in",
    status_code=status.HTTP_201_CREATED,
)
def check_in(session_id: int, body: CheckInRequest, member: StudentDep, conn: Conn) -> CheckInResult:
    session = conn.execute(
        """
        SELECT session_status
        FROM attendance_sessions
        WHERE class_id = %s AND session_id = %s
        FOR SHARE
        """,
        (member.class_id, session_id),
    ).fetchone()

    if session is None:
        raise HTTPException(404, detail="session_not_found")
    if session["session_status"] != "open":
        raise HTTPException(409, detail="session_closed")

    existing = conn.execute(
        """
        SELECT 1 FROM attendance_records
        WHERE session_id = %s AND user_id = %s
        AND attendance_status IN ('present', 'flagged')
        """,
        (session_id, member.user.user_id),
    ).fetchone()

    if existing is not None:
        raise HTTPException(409, detail="already_checked_in")
    result = code_status(str(session_id), body.code)
    if result == "wrong":
        raise HTTPException(422, detail="wrong_code")
    if result == "expired":
        raise HTTPException(422, detail="expired_code")

    student_location = None
    if body.location is not None:
        student_location = Location(
            latitude=body.location.latitude,
            longitude=body.location.longitude,
            accuracy=body.location.accuracy,
        )

    flag_reason = geofence_flag(str(session_id), student_location)
    attendance_status = "present" if flag_reason is None else "flagged"

    record = conn.execute(
        """
        INSERT INTO attendance_records
            (session_id, user_id, attendance_status, flag_reason, verified_at)
        VALUES (%s, %s, %s, %s, now())
        ON CONFLICT (session_id, user_id) DO NOTHING
        RETURNING attendance_status, flag_reason
        """,
        (session_id, member.user.user_id, attendance_status, flag_reason),
    ).fetchone()

    if record is None:
        raise HTTPException(409, detail="already_checked_in")

    # Commit first, so the instructor's page sees the check-in when it refetches.
    conn.commit()
    hub.publish(session_topic(session_id))
    return CheckInResult(**record)


@router.get("/classes/{class_id}/sessions/{session_id}/check-in")
def check_in_window(session_id: int, member: StudentDep, conn: Conn) -> CheckInWindow:
    session = conn.execute(
        """
        SELECT session_status
        FROM attendance_sessions
        WHERE class_id = %s AND session_id = %s
        """,
        (member.class_id, session_id),
    ).fetchone()

    if session is None:
        raise HTTPException(404, detail="session_not_found")
    if session["session_status"] != "open":
        raise HTTPException(409, detail="session_closed")

    return CheckInWindow(expires_at=current_code_expiry(str(session_id)))
