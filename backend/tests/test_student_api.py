"""Student API tests for issue #6."""
import os

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.db import lifespan
from backend.helpers.locations import close_session_state
from backend.routers import auth, faculty, student

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)


@pytest.fixture(scope="module")
def client():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(faculty.router)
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
    opened = start(client)
    assert opened.status_code == 201
    session = opened.json()
    session_id = session["session_id"]
    path = f"/classes/1/sessions/{session_id}/check-in"
    priya = headers(client, "pnair@example.edu")
    body = {"code": session["code"]}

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
