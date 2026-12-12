import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_settings
from backend.db import lifespan
from backend.routers import auth, faculty, health, locations, sessions
from backend.services.licensing_client import verify_license

logger = logging.getLogger(__name__)


@asynccontextmanager
async def app_lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()

    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not set")

    if settings.license_skip:
        if settings.app_env != "development":
            raise RuntimeError(
                "ROSTERA_LICENSE_SKIP is only allowed when APP_ENV=development"
            )

        logger.warning(
            "License verification is SKIPPED. "
            "This mode is for local development only."
        )
        app.state.license = {
            "valid": True,
            "mode": "development-bypass",
        }
    else:
        if not settings.license_key:
            raise RuntimeError("ROSTERA_LICENSE_KEY is not set")

        license_result = await verify_license(settings.license_key)

        if not license_result.get("valid"):
            reason = license_result.get("reason", "unknown")
            raise RuntimeError(f"Rostera license verification failed: {reason}")

        app.state.license = license_result

    async with lifespan(app):
        yield


app = FastAPI(title="Rostera API", lifespan=app_lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(faculty.router)
app.include_router(sessions.router)
app.include_router(locations.router)
