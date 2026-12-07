"""Configuration for the standalone licensing service."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str
    jwt_secret: str
    jwt_expire_minutes: int
    service_auth_token: str


def get_settings() -> Settings:
    database_url = os.environ.get("LICENSING_DATABASE_URL")
    jwt_secret = os.environ.get("LICENSING_JWT_SECRET")
    service_auth_token = os.environ.get("LICENSING_SERVICE_TOKEN")

    if not database_url:
        raise RuntimeError("LICENSING_DATABASE_URL is not set")

    if not jwt_secret or len(jwt_secret.encode()) < 32:
        raise RuntimeError("LICENSING_JWT_SECRET must be at least 32 bytes")

    if not service_auth_token:
        raise RuntimeError("LICENSING_SERVICE_TOKEN is not set")

    return Settings(
        database_url=database_url,
        jwt_secret=jwt_secret,
        jwt_expire_minutes=int(
            os.environ.get("LICENSING_JWT_EXPIRE_MINUTES", "60")
        ),
        service_auth_token=service_auth_token,
    )
