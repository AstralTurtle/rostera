from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_settings
from backend.db import lifespan
from backend.routers import (
    add_ons,
    auth,
    health,
    institutions,
    licensing,
    payments,
    plans,
    subscription_add_ons,
    subscriptions,
)

@asynccontextmanager
async def app_lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()

    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not set")

    if not settings.licensing_database_url:
        raise RuntimeError("LICENSING_DATABASE_URL is not set")

    async with lifespan(app):
        yield

app = FastAPI(title="Rostera API", lifespan=app_lifespan)

# The Next.js app (localhost:3000) calls this API (localhost:8000) with an
# Authorization header, which the browser only allows if CORS says so.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(licensing.router)
app.include_router(institutions.router)
app.include_router(plans.router)
app.include_router(subscriptions.router)
app.include_router(add_ons.router)
app.include_router(payments.router)
app.include_router(subscription_add_ons.router)
