"""Faculty API tests (#3). Need TEST_DATABASE_URL, like test_auth_api.py.

Seed users (password "password"): 1 mchen instructor class 1, 3 srivera TA
class 1, 4 pnair student, 2 lortiz instructor class 2.
"""
import os

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.db import lifespan
from backend.helpers.codes import check_code, session_codes
from backend.helpers.locations import (
    close_session_state,
    get_session_location,
    session_locations,
)
from backend.routers import auth, faculty

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)


@pytest.fixture(scope="module")
def client():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(faculty.router)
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


def test_instructor_lists_only_taught_classes(client):
    r = client.get("/faculty/classes", headers=headers(client, "mchen@example.edu"))
    assert r.status_code == 200
    assert [(c["class_id"], c["role"]) for c in r.json()] == [(1, "instructor")]
    assert r.json()[0]["open_session_id"] is None


def test_ta_lists_class(client):
    r = client.get("/faculty/classes", headers=headers(client, "srivera@example.edu"))
    assert [(c["class_id"], c["role"]) for c in r.json()] == [(1, "ta")]


def test_student_only_gets_empty_list(client):
    r = client.get("/faculty/classes", headers=headers(client, "pnair@example.edu"))
    assert r.status_code == 200
    assert r.json() == []


def test_classes_requires_login(client):
    assert client.get("/faculty/classes").status_code == 401


def test_student_cannot_start(client):
    assert start(client, "pnair@example.edu").status_code == 403


def test_instructor_of_other_class_cannot_start(client):
    assert start(client, "lortiz@example.edu", class_id=1).status_code == 403


def test_start_without_location(client):
    r = start(client)
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "open"
    assert body["class_id"] == 1
    assert body["location_recorded"] is False
    assert check_code(str(body["session_id"]), body["code"])
    assert get_session_location(str(body["session_id"])) is None


def test_start_with_location(client):
    r = start(client, latitude=40.7, longitude=-74.0, accuracy=12.5)
    assert r.status_code == 201
    assert r.json()["location_recorded"] is True
    loc = get_session_location(str(r.json()["session_id"]))
    assert (loc.latitude, loc.longitude, loc.accuracy) == (40.7, -74.0, 12.5)


def test_second_open_session_conflicts(client):
    assert start(client).status_code == 201
    assert start(client, "srivera@example.edu").status_code == 409


def test_list_shows_open_session(client):
    sid = start(client).json()["session_id"]
    r = client.get("/faculty/classes", headers=headers(client, "mchen@example.edu"))
    assert r.json()[0]["open_session_id"] == sid


@pytest.mark.parametrize(
    "body",
    [
        {"latitude": 40.0},
        {"longitude": -74.0},
        {"latitude": 91, "longitude": 0},
        {"latitude": 0, "longitude": 181},
        {"latitude": 0, "longitude": 0, "accuracy": -1},
    ],
)
def test_invalid_location_rejected(client, body):
    assert start(client, **body).status_code == 422


def test_code_endpoint_returns_same_code(client):
    started = start(client).json()
    r = client.get(
        f"/classes/1/sessions/{started['session_id']}/code",
        headers=headers(client, "mchen@example.edu"),
    )
    assert r.status_code == 200
    assert r.json()["code"] == started["code"]
    assert r.json()["expires_at"] == started["expires_at"]


def test_code_regenerated_after_cache_loss(client):
    sid = start(client).json()["session_id"]
    session_codes.pop(str(sid))
    r = client.get(
        f"/classes/1/sessions/{sid}/code", headers=headers(client, "mchen@example.edu")
    )
    assert r.status_code == 200
    assert check_code(str(sid), r.json()["code"])


def test_code_endpoint_404_for_wrong_class_or_unknown(client):
    sid = start(client).json()["session_id"]
    h = headers(client, "lortiz@example.edu")  # instructor of class 2 only
    assert client.get(f"/classes/2/sessions/{sid}/code", headers=h).status_code == 404
    assert client.get("/classes/2/sessions/9999/code", headers=h).status_code == 404


def test_code_endpoint_409_for_closed_session(client):
    # Seed session 1 is closed and belongs to class 1.
    r = client.get(
        "/classes/1/sessions/1/code", headers=headers(client, "mchen@example.edu")
    )
    assert r.status_code == 409


def test_code_endpoint_forbidden_for_student(client):
    sid = start(client).json()["session_id"]
    r = client.get(
        f"/classes/1/sessions/{sid}/code", headers=headers(client, "pnair@example.edu")
    )
    assert r.status_code == 403


def test_close_session_state_clears_caches():
    session_codes["999"].appendleft("ABC123")
    session_locations["999"] = object()
    close_session_state("999")
    assert "999" not in session_codes
    assert "999" not in session_locations
