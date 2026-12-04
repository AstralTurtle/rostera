"""Settings read from environment variables."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    licensing_database_url: str | None
    jwt_secret: str
    jwt_expire_minutes: int
    cors_origins: list[str]


def _required(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"{name} is not set")
    return value


def get_settings() -> Settings:
    jwt_secret = _required("JWT_SECRET")

    if len(jwt_secret.encode()) < 32:
        raise RuntimeError("JWT_SECRET must be at least 32 bytes")

    return Settings(
        database_url=os.environ.get("DATABASE_URL"),
        licensing_database_url=os.environ.get("LICENSING_DATABASE_URL"),
        jwt_secret=jwt_secret,
        jwt_expire_minutes=int(
            os.environ.get("JWT_EXPIRE_MINUTES", "60")
        ),
        cors_origins=os.environ.get(
            "CORS_ORIGINS", "http://localhost:3000"
        ).split(","),
    )
