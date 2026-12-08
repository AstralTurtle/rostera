"""Session API tests (#5). Need TEST_DATABASE_URL, like test_auth_api.py.

Class 1 in the seed: 1 mchen instructor, 3 srivera TA, and three students:
4 pnair, 5 jlee, 6 aokafor. 2 lortiz is the instructor of class 2 only.
"""
import csv
import io
import os

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.db import lifespan
from backend.helpers.codes import session_codes
from backend.helpers.locations import close_session_state, get_session_location
from backend.routers import auth, faculty, sessions

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)

INSTRUCTOR = "mchen@example.edu"
TA = "srivera@example.edu"
STUDENT = "pnair@example.edu"
OUTSIDER = "lortiz@example.edu"


@pytest.fixture(scope="module")
def client():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(faculty.router)
    app.include_router(sessions.router)
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db():
    with psycopg.connect(os.environ["TEST_DATABASE_URL"], autocommit=True) as conn:
        yield conn


@pytest.fixture
def sid(client, db):
    """A new open session in class 1, deleted after the test."""
    r = client.post(
        "/classes/1/sessions",
        json={"latitude": 40.7, "longitude": -74.0},
        headers=headers(client, INSTRUCTOR),
    )
    assert r.status_code == 201
    session_id = r.json()["session_id"]
    yield session_id
    db.execute("DELETE FROM attendance_sessions WHERE session_id = %s", (session_id,))
    close_session_state(str(session_id))


def headers(client, email):
    r = client.post("/auth/login", data={"username": email, "password": "password"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def call(client, method, session_id, path="", email=INSTRUCTOR, class_id=1):
    return client.request(
        method,
        f"/classes/{class_id}/sessions/{session_id}{path}",
        headers=headers(client, email) if email else {},
    )


def view(client, session_id, **kw):
    return call(client, "GET", session_id, **kw)


def close(client, session_id, **kw):
    return call(client, "POST", session_id, "/close", **kw)


def export(client, session_id, **kw):
    return call(client, "GET", session_id, "/export.csv", **kw)


def check_in(db, session_id, user_id, status="present", reason=None):
    db.execute(
        "INSERT INTO attendance_records VALUES (%s, %s, %s, now(), %s)",
        (session_id, user_id, status, reason),
    )


def statuses(body):
    return {s["user_id"]: s["status"] for s in body["students"]}


@pytest.mark.parametrize("action", [view, close, export])
@pytest.mark.parametrize(
    ("email", "expected"), [(STUDENT, 403), (OUTSIDER, 403), (None, 401)]
)
def test_only_class_staff_allowed(client, sid, action, email, expected):
    assert action(client, sid, email=email).status_code == expected


@pytest.mark.parametrize("action", [view, close, export])
def test_404_for_wrong_class_or_unknown(client, sid, action):
    assert action(client, sid, email=OUTSIDER, class_id=2).status_code == 404
    assert action(client, 999999).status_code == 404
    assert view(client, sid).json()["status"] == "open"


@pytest.mark.parametrize("email", [INSTRUCTOR, TA])
def test_open_session_before_any_check_in(client, sid, email):
    r = view(client, sid, email=email)
    assert r.status_code == 200
    body = r.json()
    assert (body["status"], body["checked_in"], body["total"]) == ("open", 0, 3)
    # Staff aren't on the list.
    assert statuses(body) == {4: "not_yet", 5: "not_yet", 6: "not_yet"}


def test_open_session_counts_present_and_flagged(client, sid, db):
    check_in(db, sid, 4)
    check_in(db, sid, 5, "flagged", "Out of range")
    body = view(client, sid).json()
    assert (body["checked_in"], body["total"]) == (2, 3)
    assert statuses(body) == {4: "present", 5: "flagged", 6: "not_yet"}
    flagged = next(s for s in body["students"] if s["user_id"] == 5)
    assert flagged["flag_reason"] == "Out of range"
    assert flagged["verified_at"] is not None


def test_viewing_saves_nothing(client, sid, db):
    view(client, sid)
    n = db.execute(
        "SELECT count(*) FROM attendance_records WHERE session_id = %s", (sid,)
    ).fetchone()[0]
    assert n == 0


def test_close_saves_absent_and_keeps_existing(client, sid, db):
    check_in(db, sid, 4)
    check_in(db, sid, 5, "flagged", "Out of range")
    r = close(client, sid)
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "closed"
    assert body["closed_at"] is not None
    assert (body["checked_in"], body["total"]) == (2, 3)

    saved = db.execute(
        "SELECT user_id, attendance_status, flag_reason FROM attendance_records "
        "WHERE session_id = %s ORDER BY user_id",
        (sid,),
    ).fetchall()
    assert saved == [
        (4, "present", None),
        (5, "flagged", "Out of range"),
        (6, "absent", None),
    ]
    assert view(client, sid).json() == body


def test_ta_can_close(client, sid):
    assert close(client, sid, email=TA).status_code == 200


def test_close_twice_is_409(client, sid):
    first = close(client, sid).json()
    assert close(client, sid).status_code == 409
    assert view(client, sid).json() == first


def test_close_clears_code_and_location(client, sid):
    assert get_session_location(str(sid)) is not None
    close(client, sid)
    assert str(sid) not in session_codes
    assert get_session_location(str(sid)) is None
    assert call(client, "GET", sid, "/code").status_code == 409


def test_new_session_can_start_after_close(client, sid, db):
    close(client, sid)
    r = client.post("/classes/1/sessions", json={}, headers=headers(client, INSTRUCTOR))
    assert r.status_code == 201
    new_id = r.json()["session_id"]
    db.execute("DELETE FROM attendance_sessions WHERE session_id = %s", (new_id,))
    close_session_state(str(new_id))


def test_closed_results_ignore_later_enrollment_changes(client, sid, db):
    before = close(client, sid).json()
    db.execute("DELETE FROM enrollment WHERE class_id = 1 AND user_id = 6")
    db.execute(
        "INSERT INTO enrollment (class_id, user_id, role) VALUES (1, 2, 'student')"
    )
    try:
        assert view(client, sid).json() == before
    finally:
        db.execute("DELETE FROM enrollment WHERE class_id = 1 AND user_id = 2")
        db.execute(
            "INSERT INTO enrollment (class_id, user_id, role) VALUES (1, 6, 'student')"
        )


def test_export_is_409_while_open(client, sid):
    assert export(client, sid).status_code == 409


def test_export_seeded_session(client):
    r = export(client, 1)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert 'filename="attendance-session-1.csv"' in r.headers["content-disposition"]
    rows = list(csv.reader(io.StringIO(r.content.decode("utf-8-sig"))))
    # The seed's 10:02 and 10:04 are New York time (UTC-5).
    assert rows == [
        ["name", "email", "status", "checked_in_at_utc", "flag_reason"],
        ["Amara Okafor", "aokafor@example.edu", "absent", "", ""],
        ["Jordan Lee", "jlee@example.edu", "flagged", "2026-11-18 15:04:00",
         "Outside the geofence radius"],
        ["Priya Nair", "pnair@example.edu", "present", "2026-11-18 15:02:00", ""],
    ]


def test_export_blocks_formulas_and_keeps_accents(client, sid, db):
    db.execute("UPDATE users SET full_name = '=1+1, José' WHERE user_id = 4")
    try:
        check_in(db, sid, 4, "flagged", "@risky")
        close(client, sid)
        r = export(client, sid)
        rows = list(csv.DictReader(io.StringIO(r.content.decode("utf-8-sig"))))
        row = next(x for x in rows if x["email"] == STUDENT)
        assert row["name"] == "'=1+1, José"
        assert row["flag_reason"] == "'@risky"
    finally:
        db.execute("UPDATE users SET full_name = 'Priya Nair' WHERE user_id = 4")
