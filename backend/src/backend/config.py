"""Settings read from environment variables (set in docker-compose.yml)."""
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str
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
    # HS256 needs a key of at least 32 bytes to be secure (RFC 7518 3.2).
    if len(jwt_secret.encode()) < 32:
        raise RuntimeError("JWT_SECRET must be at least 32 bytes")
    return Settings(
        database_url=_required("DATABASE_URL"),
        jwt_secret=jwt_secret,
        jwt_expire_minutes=int(os.environ.get("JWT_EXPIRE_MINUTES", "60")),
        cors_origins=os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(","),
    )
