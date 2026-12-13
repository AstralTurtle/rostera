"""GET /analytics/status (#11). Needs TEST_DATABASE_URL, like test_auth_api.py."""
import os

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.db import lifespan
from backend.routers import analytics, auth

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)


@pytest.fixture(scope="module")
def app():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(analytics.router)
    return app


@pytest.fixture(scope="module")
def client(app):
    with TestClient(app) as c:
        yield c


def headers(client, email="mchen@example.edu"):
    r = client.post("/auth/login", data={"username": email, "password": "password"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_needs_login(client):
    assert client.get("/analytics/status").status_code == 401


@pytest.mark.parametrize("enabled", [True, False])
def test_reports_license_add_on(app, client, enabled):
    app.state.analytics_enabled = enabled
    r = client.get("/analytics/status", headers=headers(client))
    assert r.status_code == 200
    assert r.json() == {"enabled": enabled}


def test_off_when_license_not_checked(app, client):
    # e.g. an app built without the startup license check.
    if hasattr(app.state, "analytics_enabled"):
        del app.state.analytics_enabled
    r = client.get("/analytics/status", headers=headers(client))
    assert r.json() == {"enabled": False}
