import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    jwt_secret: str
    jwt_expire_minutes: int
    cors_origins: list[str]
    licensing_service_url: str
    licensing_service_token: str
    license_key: str | None
    geofence_radius_m: float
    app_env: str
    license_skip: bool


def _required(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"{name} is not set")
    return value


def get_settings() -> Settings:
    jwt_secret = _required("JWT_SECRET")
    if len(jwt_secret.encode()) < 32:
        raise RuntimeError("JWT_SECRET must be at least 32 bytes")

    app_env = os.environ.get("APP_ENV", "production").strip().lower()
    license_skip_value = os.environ.get(
        "ROSTERA_LICENSE_SKIP", "false"
    ).strip().lower()
    if license_skip_value not in {"true", "false", "1", "0", "yes", "no", "on", "off"}:
        raise RuntimeError("ROSTERA_LICENSE_SKIP must be a boolean value")
    license_skip = license_skip_value in {"true", "1", "yes", "on"}

    geofence_radius_m = float(os.environ.get("GEOFENCE_RADIUS_M", "100"))
    if geofence_radius_m <= 0:
        raise RuntimeError("GEOFENCE_RADIUS_M must be positive")

    cors_origins = [
        origin.strip()
        for origin in os.environ.get(
            "CORS_ORIGINS", "http://localhost:3000"
        ).split(",")
        if origin.strip()
    ]

    return Settings(
        database_url=os.environ.get("DATABASE_URL"),
        jwt_secret=jwt_secret,
        jwt_expire_minutes=int(os.environ.get("JWT_EXPIRE_MINUTES", "60")),
        cors_origins=cors_origins,
        licensing_service_url=os.environ.get(
            "LICENSING_SERVICE_URL",
            "http://licensing-api:8001",
        ).rstrip("/"),
        licensing_service_token=os.environ.get(
            "LICENSING_SERVICE_TOKEN", ""
        ),
        license_key=os.environ.get("ROSTERA_LICENSE_KEY"),
        geofence_radius_m=geofence_radius_m,
        app_env=app_env,
        license_skip=license_skip,
    )
