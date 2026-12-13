from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_settings
from backend.db import lifespan
from backend.routers import auth, faculty, health, locations, sessions
from backend.services.analytics_access import analytics_enabled, sync_analytics_access
from backend.services.licensing_client import verify_license


@asynccontextmanager
async def app_lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()

    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not set")

    if not settings.license_key:
        raise RuntimeError("ROSTERA_LICENSE_KEY is not set")

    license_result = await verify_license(settings.license_key)

    if not license_result.get("valid"):
        reason = license_result.get("reason", "unknown")
        raise RuntimeError(f"Rostera license verification failed: {reason}")

    app.state.license = license_result
    app.state.analytics_enabled = analytics_enabled(license_result)

    async with lifespan(app):
        with app.state.pool.connection() as conn:
            sync_analytics_access(conn, app.state.analytics_enabled)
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
