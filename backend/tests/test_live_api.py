"""WebSocket live-update tests. Need TEST_DATABASE_URL, like test_auth_api.py.

Class 1 in the seed: 1 mchen instructor, 3 srivera TA, and three students:
4 pnair, 5 jlee, 6 aokafor. 2 lortiz is the instructor of class 2 only.
"""
import os

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.db import lifespan
from backend.helpers.live import Hub, class_topic, session_topic
from backend.helpers.locations import close_session_state
from backend.routers import auth, faculty, live, sessions, student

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
    for module in (auth, faculty, sessions, student, live):
        app.include_router(module.router)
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


def token(client, email):
    r = client.post("/auth/login", data={"username": email, "password": "password"})
    return r.json()["access_token"]


def auth_headers(client, email):
    return {"Authorization": f"Bearer {token(client, email)}"}


def start(client):
    r = client.post("/classes/1/sessions", json={}, headers=auth_headers(client, INSTRUCTOR))
    assert r.status_code == 201
    return r.json()


def open_socket(client, path, email):
    """Connect and send the token. Use as `with open_socket(...) as ws`."""
    ws = client.websocket_connect(path)

    class _Ctx:
        def __enter__(self):
            self.ws = ws.__enter__()
            self.ws.send_json({"token": token(client, email)})
            return self.ws

        def __exit__(self, *exc):
            return ws.__exit__(*exc)

    return _Ctx()


def refused_code(client, path, email, *, first=None):
    """The close code the server refuses a socket with."""
    with client.websocket_connect(path) as ws:
        ws.send_json(first if first is not None else {"token": token(client, email)})
        with pytest.raises(WebSocketDisconnect) as refused:
            ws.receive_json()
    return refused.value.code


def test_staff_hear_check_ins_and_close(client):
    s = start(client)
    path = f"/classes/1/sessions/{s['session_id']}/live"
    with open_socket(client, path, TA) as ws:
        assert ws.receive_json() == {"type": "ready"}

        r = client.post(
            f"/classes/1/sessions/{s['session_id']}/check-in",
            json={"code": s["code"]},
            headers=auth_headers(client, STUDENT),
        )
        assert r.status_code == 201
        assert ws.receive_json() == {"type": "changed"}
        # The check-in is already visible when the page refetches.
        view = client.get(
            f"/classes/1/sessions/{s['session_id']}",
            headers=auth_headers(client, INSTRUCTOR),
        ).json()
        assert view["checked_in"] == 1

        r = client.post(
            f"/classes/1/sessions/{s['session_id']}/close",
            headers=auth_headers(client, INSTRUCTOR),
        )
        assert r.status_code == 200
        assert ws.receive_json() == {"type": "changed"}


def test_students_hear_a_session_start_and_close(client):
    with open_socket(client, "/student/live", STUDENT) as ws:
        assert ws.receive_json() == {"type": "ready"}

        s = start(client)
        assert ws.receive_json() == {"type": "changed"}
        classes = client.get("/student/classes", headers=auth_headers(client, STUDENT))
        assert classes.json()[0]["open_session_id"] == s["session_id"]

        client.post(
            f"/classes/1/sessions/{s['session_id']}/close",
            headers=auth_headers(client, INSTRUCTOR),
        )
        assert ws.receive_json() == {"type": "changed"}


def test_other_sessions_and_classes_are_not_heard(client):
    s = start(client)
    # Staff of another class (2) can't listen to this one...
    path = f"/classes/1/sessions/{s['session_id']}/live"
    assert refused_code(client, path, OUTSIDER) == 4403
    # ...and a student of class 1 is not staff.
    assert refused_code(client, path, STUDENT) == 4403
    # A session that isn't in the class named in the URL.
    assert refused_code(client, f"/classes/2/sessions/{s['session_id']}/live", OUTSIDER) == 4404
    assert refused_code(client, "/classes/1/sessions/999999/live", INSTRUCTOR) == 4404


@pytest.mark.parametrize(
    "first", [{"token": "not-a-jwt"}, {"token": 5}, {"nope": 1}, [1, 2]]
)
def test_bad_first_message_is_refused(client, first):
    assert refused_code(client, "/student/live", None, first=first) == 4401


def test_hub_collapses_and_scopes_nudges():
    import asyncio

    async def run():
        hub = Hub()
        with hub.subscribe([session_topic(1)]) as a, hub.subscribe(
            [class_topic(1)]
        ) as b:
            hub.publish(session_topic(1))
            hub.publish(session_topic(1))
            await asyncio.sleep(0)
            assert a.changed.is_set() and not b.changed.is_set()
        # Unsubscribed on exit; publishing again is a harmless no-op.
        hub.publish(session_topic(1), class_topic(1))
        assert not hub._subscriptions

    asyncio.run(run())
