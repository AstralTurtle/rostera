import os

# Settings are read from the environment. Unit tests only need these to
# exist; the API tests also need a real database (see test_auth_api.py).
os.environ.setdefault("JWT_SECRET", "test-secret-at-least-32-bytes-long!!")
os.environ.setdefault(
    "DATABASE_URL",
    os.environ.get("TEST_DATABASE_URL", "postgresql://unused@localhost/unused"),
)
