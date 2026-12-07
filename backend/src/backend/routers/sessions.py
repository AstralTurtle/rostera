"""View an attendance session, close it, and download the results (#5).

The live page refetches the GET route when routers/live.py says something
changed. Starting a session and reading its code are in routers/faculty.py (#3).
"""
import csv
import io
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Response, status
from psycopg import errors
from pydantic import BaseModel

from backend.db import Conn
from backend.helpers.live import class_topic, hub, session_topic
from backend.helpers.locations import close_session_state
from backend.routers.faculty import StaffDep

router = APIRouter(
    prefix="/classes/{class_id}/sessions/{session_id}", tags=["sessions"]
)


class StudentAttendance(BaseModel):
    user_id: int
    full_name: str
    email: str
    # not_yet is never saved. It means "no record, and still open".
    status: Literal["present", "flagged", "absent", "not_yet"]
    verified_at: datetime | None
    flag_reason: str | None


class SessionView(BaseModel):
    session_id: int
    class_id: int
    status: Literal["open", "closed"]
    started_at: datetime
    closed_at: datetime | None
    checked_in: int  # present + flagged
    total: int
    students: list[StudentAttendance]


def _get_session(conn: Conn, class_id: int, session_id: int) -> dict[str, Any]:
    row = conn.execute(
        """
        SELECT session_id, class_id, session_status, started_at, closed_at
        FROM attendance_sessions
        WHERE session_id = %s AND class_id = %s
        """,
        (session_id, class_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Session not found")
    return row


def _get_students(conn: Conn, session: dict[str, Any]) -> list[StudentAttendance]:
    if session["session_status"] == "open":
        # Everyone enrolled as a student, whether or not they checked in.
        rows = conn.execute(
            """
            SELECT u.user_id, u.full_name, u.email,
                   COALESCE(r.attendance_status, 'not_yet') AS status,
                   r.verified_at, r.flag_reason
            FROM enrollment e
            JOIN users u ON u.user_id = e.user_id
            LEFT JOIN attendance_records r
                   ON r.user_id = e.user_id AND r.session_id = %s
            WHERE e.class_id = %s AND e.role = 'student'
            ORDER BY u.full_name, u.user_id
            """,
            (session["session_id"], session["class_id"]),
        ).fetchall()
    else:
        # Saved records only, so later enrollment changes don't alter results.
        rows = conn.execute(
            """
            SELECT u.user_id, u.full_name, u.email,
                   r.attendance_status AS status, r.verified_at, r.flag_reason
            FROM attendance_records r
            JOIN users u ON u.user_id = r.user_id
            WHERE r.session_id = %s
            ORDER BY u.full_name, u.user_id
            """,
            (session["session_id"],),
        ).fetchall()
    return [StudentAttendance(**r) for r in rows]


def _build_view(conn: Conn, session: dict[str, Any]) -> SessionView:
    students = _get_students(conn, session)
    return SessionView(
        session_id=session["session_id"],
        class_id=session["class_id"],
        status=session["session_status"],
        started_at=session["started_at"],
        closed_at=session["closed_at"],
        checked_in=sum(s.status in ("present", "flagged") for s in students),
        total=len(students),
        students=students,
    )


@router.get("")
def view_session(session_id: int, member: StaffDep, conn: Conn) -> SessionView:
    """Who has checked in so far. The live page refetches this on each nudge."""
    return _build_view(conn, _get_session(conn, member.class_id, session_id))


@router.post("/close")
def close_session(session_id: int, member: StaffDep, conn: Conn) -> SessionView:
    """Close the session and save everyone who didn't check in as absent."""
    _get_session(conn, member.class_id, session_id)  # 404 if not in this class

    # The stored procedure (migration 000003) does both steps. Its status
    # check is part of its update, so two requests can't both close.
    try:
        conn.execute("CALL close_attendance_session(%s)", (session_id,))
    except errors.ObjectNotInPrerequisiteState:
        conn.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, detail="Session is already closed"
        ) from None
    except errors.NoDataFound:  # deleted since the check above
        conn.rollback()
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Session not found"
        ) from None

    session = _get_session(conn, member.class_id, session_id)
    view = _build_view(conn, session)

    # Save first, so a failed save doesn't clear the code of an open session.
    conn.commit()
    close_session_state(str(session_id))
    hub.publish(session_topic(session_id), class_topic(member.class_id))
    return view


def _safe_cell(text: str) -> str:
    """Stop spreadsheet apps from running a cell's text as a formula."""
    return "'" + text if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


@router.get("/export.csv", response_class=Response)
def export_csv(session_id: int, member: StaffDep, conn: Conn) -> Response:
    """Download the results of a closed session."""
    session = _get_session(conn, member.class_id, session_id)
    if session["session_status"] != "closed":
        raise HTTPException(
            status.HTTP_409_CONFLICT, detail="Close the session before exporting"
        )

    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(["name", "email", "status", "checked_in_at_utc", "flag_reason"])
    for s in _get_students(conn, session):
        checked_in_at = ""
        if s.verified_at is not None:
            checked_in_at = s.verified_at.astimezone(timezone.utc).strftime(
                "%Y-%m-%d %H:%M:%S"
            )
        writer.writerow([
            _safe_cell(s.full_name),
            _safe_cell(s.email),
            s.status,
            checked_in_at,
            _safe_cell(s.flag_reason or ""),
        ])

    return Response(
        # utf-8-sig helps Excel show accented names correctly.
        content=out.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": (
                f'attachment; filename="attendance-session-{session_id}.csv"'
            )
        },
    )
