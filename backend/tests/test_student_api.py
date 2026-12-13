"""Student API tests for issue #6."""
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.db import lifespan
from backend.helpers import codes
from backend.helpers.locations import close_session_state
from backend.routers import auth, faculty, sessions, student

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)


@pytest.fixture(scope="module")
def client():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(faculty.router)
    app.include_router(sessions.router)
    app.include_router(student.router)
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def clean_sessions():
    """Remove sessions created by a test (the seed has only closed session 1)."""
    yield
    with psycopg.connect(os.environ["TEST_DATABASE_URL"], autocommit=True) as conn:
        ids = conn.execute(
            "DELETE FROM attendance_sessions WHERE session_id > 1 RETURNING session_id"
        ).fetchall()
    for (sid,) in ids:
        close_session_state(str(sid))


def headers(client, email):
    r = client.post(
        "/auth/login", data={"username": email, "password": "password"}
    )
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def start(client, email="mchen@example.edu", class_id=1, **body):
    return client.post(
        f"/classes/{class_id}/sessions", json=body, headers=headers(client, email)
    )


def test_student_sees_enrolled_classes_and_which_session_is_open(client):
    priya = headers(client, "pnair@example.edu")

    response = client.get("/student/classes", headers=priya)
    assert response.status_code == 200
    assert [(c["class_id"], c["open_session_id"]) for c in response.json()] == [
        (1, None),
        (2, None),
    ]

    opened = start(client, email="mchen@example.edu", class_id=1)
    assert opened.status_code == 201
    session_id = opened.json()["session_id"]

    response = client.get("/student/classes", headers=priya)
    assert response.status_code == 200
    assert [(c["class_id"], c["open_session_id"]) for c in response.json()] == [
        (1, session_id),
        (2, None),
    ]


def test_student_checks_in_once(client):
    room = {"latitude": 40.82, "longitude": -73.95, "accuracy": 5.0}
    opened = start(client, **room)
    assert opened.status_code == 201
    session = opened.json()
    session_id = session["session_id"]
    path = f"/classes/1/sessions/{session_id}/check-in"
    priya = headers(client, "pnair@example.edu")
    body = {"code": session["code"], "location": room}

    first = client.post(path, json=body, headers=priya)
    assert first.status_code == 201
    assert first.json() == {"attendance_status": "present", "flag_reason": None}

    retry = client.post(path, json=body, headers=priya)
    assert retry.status_code == 409
    assert retry.json()["detail"] == "already_checked_in"

    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as conn:
        rows = conn.execute(
            """
            SELECT u.email, r.attendance_status, r.verified_at IS NOT NULL
            FROM attendance_records r
            JOIN users u ON u.user_id = r.user_id
            WHERE r.session_id = %s
            """,
            (session_id,),
        ).fetchall()

    assert rows == [("pnair@example.edu", "present", True)]


def attendance(session_id, email="pnair@example.edu"):
    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as conn:
        return conn.execute(
            """SELECT attendance_status, flag_reason, verified_at
               FROM attendance_records JOIN users USING (user_id)
               WHERE session_id = %s AND email = %s""",
            (session_id, email),
        ).fetchone()


@pytest.mark.parametrize("first_status", ["present", "flagged"])
def test_checked_in_student_retries_after_code_expires(client, monkeypatch, first_status):
    room = {"latitude": 40.82, "longitude": -73.95, "accuracy": 5.0}
    opened = start(client, **room)
    assert opened.status_code == 201
    session = opened.json()

    path = f"/classes/1/sessions/{session['session_id']}/check-in"
    priya = headers(client, "pnair@example.edu")
    body = {"code": session["code"]}
    if first_status == "present":
        body["location"] = room

    first = client.post(path, json=body, headers=priya)
    assert first.status_code == 201

    # Advance the code helper's clock to the end of the grace period.
    original = attendance(session["session_id"])
    assert original[0] == first_status
    expired_at = datetime.fromisoformat(session["expires_at"]) + codes.GRACE
    monkeypatch.setattr(codes, "_now", lambda: expired_at)
    assert codes.code_status(str(session["session_id"]), session["code"]) == "expired"

    retry = client.post(path, json=body, headers=priya)
    assert retry.status_code == 409
    assert retry.json()["detail"] == "already_checked_in"
    assert attendance(session["session_id"]) == original


@pytest.mark.parametrize("expired", [False, True], ids=["wrong-code", "expired-code"])
def test_reject_invalid_first_code(client, monkeypatch, expired):
    session = start(client).json()
    submitted = "invalid"
    expected = "wrong_code"
    if expired:
        expired_at = datetime.fromisoformat(session["expires_at"]) + codes.GRACE
        monkeypatch.setattr(codes, "_now", lambda: expired_at)
        submitted = session["code"]
        expected = "expired_code"
    response = client.post(
        f"/classes/1/sessions/{session['session_id']}/check-in",
        json={"code": submitted}, headers=headers(client, "pnair@example.edu"),
    )
    assert response.status_code == 422
    assert response.json()["detail"] == expected
    assert attendance(session["session_id"]) is None


@pytest.mark.parametrize(("email", "class_id", "status"), [
    (None, 1, 401),
    ("mchen@example.edu", 1, 403),
    ("lortiz@example.edu", 1, 403),
    ("pnair@example.edu", 2, 404),
])
def test_check_in_requires_student_and_matching_class(client, email, class_id, status):
    session = start(client).json()
    response = client.post(
        f"/classes/{class_id}/sessions/{session['session_id']}/check-in",
        json={"code": session["code"]}, headers=headers(client, email) if email else {},
    )
    assert response.status_code == status
    if status == 404:
        assert response.json()["detail"] == "session_not_found"
    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as conn:
        assert conn.execute("SELECT 1 FROM attendance_records WHERE session_id = %s",
                            (session["session_id"],)).fetchone() is None


def wait_for_blocked_request(conn, blocker):
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        row = conn.execute(
            """SELECT pid FROM pg_stat_activity
               WHERE %s = ANY(pg_blocking_pids(pid))""", (blocker,),
        ).fetchone()
        if row:
            return row[0]
        time.sleep(0.02)
    pytest.fail("Request did not reach the expected PostgreSQL lock")


@pytest.mark.parametrize("close_first", [False, True], ids=["check-in-first", "close-first"])
def test_close_and_check_in_race(client, close_first):
    room = {"latitude": 40.82, "longitude": -73.95, "accuracy": 5.0}
    session = start(client, **room).json()
    sid = session["session_id"]
    path = f"/classes/1/sessions/{sid}"
    maya = headers(client, "mchen@example.edu")
    priya = headers(client, "pnair@example.edu")

    def close():
        return client.post(f"{path}/close", headers=maya)

    def check_in():
        return client.post(f"{path}/check-in", headers=priya,
                           json={"code": session["code"], "location": room})

    first, second = (close, check_in) if close_first else (check_in, close)
    with ThreadPoolExecutor(max_workers=2) as pool:
        # Hold the session row until both real requests have queued in order.
        with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as gate:
            gate.execute("SELECT 1 FROM attendance_sessions WHERE session_id = %s FOR UPDATE", (sid,))
            first_result = pool.submit(first)
            first_pid = wait_for_blocked_request(gate, gate.info.backend_pid)
            second_result = pool.submit(second)
            wait_for_blocked_request(gate, first_pid)
        a, b = first_result.result(), second_result.result()
    closed, checked = (a, b) if close_first else (b, a)
    assert closed.status_code == 200
    if close_first:
        assert checked.status_code == 409
        assert checked.json()["detail"] == "session_closed"
        assert attendance(sid)[0] == "absent"
    else:
        assert checked.status_code == 201
        assert attendance(sid)[0] == "present"


def test_student_checks_in_without_location(client):
    room = {"latitude": 40.82, "longitude": -73.95, "accuracy": 5.0}
    opened = start(client, **room)
    assert opened.status_code == 201
    session = opened.json()

    response = client.post(
        f"/classes/1/sessions/{session['session_id']}/check-in",
        json={"code": session["code"]},
        headers=headers(client, "pnair@example.edu"),
    )

    assert response.status_code == 201
    assert response.json() == {
        "attendance_status": "flagged",
        "flag_reason": "student_location_unavailable",
    }

    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as conn:
        row = conn.execute(
            """
            SELECT r.attendance_status, r.flag_reason
            FROM attendance_records r
            JOIN users u ON u.user_id = r.user_id
            WHERE r.session_id = %s AND u.email = %s
            """,
            (session["session_id"], "pnair@example.edu"),
        ).fetchone()

    assert row == ("flagged", "student_location_unavailable")


def test_student_checks_in_outside_geofence(client):
    room = {"latitude": 40.82, "longitude": -73.95, "accuracy": 5.0}
    opened = start(client, **room)
    assert opened.status_code == 201
    session = opened.json()
    # Difference of one degree means Priya is 111km north of maya. Way too far away
    student_location = {"latitude": 41.82, "longitude": -73.95, "accuracy": 5.0}

    response = client.post(
        f"/classes/1/sessions/{session['session_id']}/check-in",
        json={"code": session["code"], "location": student_location},
        headers=headers(client, "pnair@example.edu"),
    )

    assert response.status_code == 201
    assert response.json() == {
        "attendance_status": "flagged",
        "flag_reason": "outside_geofence",
    }

    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as conn:
        row = conn.execute(
            """
            SELECT r.attendance_status, r.flag_reason
            FROM attendance_records r
            JOIN users u ON u.user_id = r.user_id
            WHERE r.session_id = %s AND u.email = %s
            """,
            (session["session_id"], "pnair@example.edu"),
        ).fetchone()

    assert row == ("flagged", "outside_geofence")


def test_student_checks_in_without_instructor_location(client):
    opened = start(client)
    assert opened.status_code == 201
    session = opened.json()
    session_id = session["session_id"]
    student_location = {"latitude": 40.82, "longitude": -73.95, "accuracy": 5.0}

    response = client.post(
        f"/classes/1/sessions/{session_id}/check-in",
        json={"code": session["code"], "location": student_location},
        headers=headers(client, "pnair@example.edu"),
    )

    assert response.status_code == 201
    assert response.json() == {
        "attendance_status": "flagged",
        "flag_reason": "instructor_location_unavailable",
    }

    with psycopg.connect(os.environ["TEST_DATABASE_URL"]) as conn:
        row = conn.execute(
            """
            SELECT r.attendance_status, r.flag_reason
            FROM attendance_records r
            JOIN users u ON u.user_id = r.user_id
            WHERE r.session_id = %s AND u.email = %s
            """,
            (session_id, "pnair@example.edu"),
        ).fetchone()

    assert row == ("flagged", "instructor_location_unavailable")


def test_student_check_in_window_shows_only_faculty_code_expiry(client):
    opened = start(client)
    assert opened.status_code == 201
    session = opened.json()
    response = client.get(
        f"/classes/1/sessions/{session['session_id']}/check-in",
        headers=headers(client, "pnair@example.edu"),
    )

    assert response.status_code == 200
    assert session["expires_at"] is not None
    assert response.json() == {"expires_at": session["expires_at"]}
