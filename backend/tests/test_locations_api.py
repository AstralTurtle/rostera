"""Instructor location routes (#7). Need TEST_DATABASE_URL, like test_auth_api.py.

Seed users (password "password"): 1 mchen instructor class 1, 3 srivera TA
class 1, 4 pnair student, 2 lortiz instructor class 2. Session 1 is closed.
"""
import os

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.db import lifespan
from backend.helpers.locations import close_session_state, get_session_location
from backend.routers import auth, faculty, locations

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)

HERE = {"latitude": 40.82, "longitude": -73.9493, "accuracy": 12.5}


@pytest.fixture(scope="module")
def client():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(faculty.router)
    app.include_router(locations.router)
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def clean_sessions():
    yield
    with psycopg.connect(os.environ["TEST_DATABASE_URL"], autocommit=True) as conn:
        ids = conn.execute(
            "DELETE FROM attendance_sessions WHERE session_id > 1 RETURNING session_id"
        ).fetchall()
    for (sid,) in ids:
        close_session_state(str(sid))


def headers(client, email="mchen@example.edu"):
    r = client.post("/auth/login", data={"username": email, "password": "password"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def open_session(client, **body) -> int:
    r = client.post("/classes/1/sessions", json=body, headers=headers(client))
    assert r.status_code == 201
    return r.json()["session_id"]


def url(session_id, class_id=1):
    return f"/classes/{class_id}/sessions/{session_id}/location"


def test_session_started_without_location_reports_none(client):
    sid = open_session(client)
    r = client.get(url(sid), headers=headers(client))
    assert r.status_code == 200
    assert r.json() == {"recorded": False, "accuracy": None}


def test_put_records_location(client):
    sid = open_session(client)
    r = client.put(url(sid), json=HERE, headers=headers(client))
    assert r.status_code == 204
    loc = get_session_location(str(sid))
    assert (loc.latitude, loc.longitude, loc.accuracy) == (40.82, -73.9493, 12.5)
    r = client.get(url(sid), headers=headers(client))
    assert r.json() == {"recorded": True, "accuracy": 12.5}


def test_put_replaces_location(client):
    sid = open_session(client, latitude=1, longitude=2)
    client.put(url(sid), json=HERE, headers=headers(client))
    assert get_session_location(str(sid)).latitude == 40.82


def test_ta_can_set_location(client):
    sid = open_session(client)
    r = client.put(url(sid), json=HERE, headers=headers(client, "srivera@example.edu"))
    assert r.status_code == 204


def test_student_cannot_set_location(client):
    sid = open_session(client)
    r = client.put(url(sid), json=HERE, headers=headers(client, "pnair@example.edu"))
    assert r.status_code == 403
    assert get_session_location(str(sid)) is None


def test_other_classes_instructor_cannot_set_location(client):
    sid = open_session(client)
    r = client.put(url(sid), json=HERE, headers=headers(client, "lortiz@example.edu"))
    assert r.status_code == 403


def test_session_from_another_class_is_not_found(client):
    sid = open_session(client)
    r = client.put(
        url(sid, class_id=2), json=HERE, headers=headers(client, "lortiz@example.edu")
    )
    assert r.status_code == 404


def test_closed_session_is_conflict(client):
    r = client.put(url(1), json=HERE, headers=headers(client))
    assert r.status_code == 409


def test_missing_session_is_not_found(client):
    assert client.get(url(9999), headers=headers(client)).status_code == 404


@pytest.mark.parametrize(
    "body",
    [
        {"latitude": 91, "longitude": 0},
        {"latitude": 0, "longitude": 181},
        {"latitude": 0, "longitude": 0, "accuracy": -1},
        {"latitude": 0},
        {},
    ],
)
def test_bad_location_is_rejected(client, body):
    sid = open_session(client)
    assert client.put(url(sid), json=body, headers=headers(client)).status_code == 422


def test_requires_login(client):
    sid = open_session(client)
    assert client.put(url(sid), json=HERE).status_code == 401
