from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_settings
from backend.db import lifespan
from backend.routers import auth, faculty, health, sessions

app = FastAPI(title="Rostera API", lifespan=lifespan)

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
app.include_router(faculty.router)
app.include_router(sessions.router)
