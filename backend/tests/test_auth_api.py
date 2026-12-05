"""API tests against a real Postgres loaded with backend/db/*.sql.

Skipped unless TEST_DATABASE_URL is set. See backend/README.md for the
one-line command that starts a throwaway database for these.

Users from 02_seed.sql (all with password "password" via 03_dev_passwords.sql):
  1 mchen   instructor in class 1, student in class 2
  2 lortiz  instructor in class 2 only
  3 srivera TA in class 1, student in class 2
  4 pnair   student in classes 1 and 2
"""
import os
from typing import Annotated

import pytest
from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient

from backend.auth import ClassMember, require_class_role
from backend.db import lifespan
from backend.routers import auth

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)

# A stand-in for real class routes (#3, #5), to exercise require_class_role.
staff_router = APIRouter()


@staff_router.get("/classes/{class_id}/staff-only")
def staff_only(
    member: Annotated[ClassMember, Depends(require_class_role("instructor", "ta"))],
):
    return {"user_id": member.user.user_id, "role": member.role}


@pytest.fixture(scope="module")
def client():
    app = FastAPI(lifespan=lifespan)
    app.include_router(auth.router)
    app.include_router(staff_router)
    with TestClient(app) as c:
        yield c


def login(client, email, password="password"):
    return client.post("/auth/login", data={"username": email, "password": password})


def auth_header(client, email):
    token = login(client, email).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_login_returns_bearer_token(client):
    r = login(client, "mchen@example.edu")
    assert r.status_code == 200
    assert r.json()["token_type"] == "bearer"
    assert r.json()["access_token"]


def test_login_ignores_email_case_and_spaces(client):
    assert login(client, "  MChen@Example.edu ").status_code == 200


def test_wrong_password_is_401(client):
    assert login(client, "mchen@example.edu", "nope").status_code == 401


def test_unknown_email_is_401(client):
    assert login(client, "nobody@example.edu").status_code == 401


def test_me_requires_token(client):
    assert client.get("/auth/me").status_code == 401


def test_me_rejects_bad_token(client):
    r = client.get("/auth/me", headers={"Authorization": "Bearer junk"})
    assert r.status_code == 401


def test_me_lists_roles_per_class(client):
    r = client.get("/auth/me", headers=auth_header(client, "mchen@example.edu"))
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == "mchen@example.edu"
    roles = {e["class_id"]: e["role"] for e in body["enrollments"]}
    assert roles == {1: "instructor", 2: "student"}


@pytest.mark.parametrize(
    ("email", "class_id", "expected_status"),
    [
        ("mchen@example.edu", 1, 200),   # instructor of class 1
        ("srivera@example.edu", 1, 200),  # TA of class 1
        ("pnair@example.edu", 1, 403),   # student in class 1
        ("lortiz@example.edu", 1, 403),  # not enrolled in class 1
        ("mchen@example.edu", 2, 403),   # instructor elsewhere, student here
        ("lortiz@example.edu", 2, 200),  # instructor of class 2
    ],
)
def test_require_class_role(client, email, class_id, expected_status):
    r = client.get(
        f"/classes/{class_id}/staff-only", headers=auth_header(client, email)
    )
    assert r.status_code == expected_status


def test_require_class_role_needs_login(client):
    assert client.get("/classes/1/staff-only").status_code == 401
