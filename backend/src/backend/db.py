"""Postgres access using separate attendance and licensing pools."""
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from typing import Annotated, Any

import psycopg
from fastapi import Depends, FastAPI, Request
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool

from backend.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()

    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not set")

    attendance_pool = ConnectionPool(
        settings.database_url,
        kwargs={"row_factory": dict_row},
        open=False,
    )

    licensing_pool = None

    if settings.licensing_database_url:
        licensing_pool = ConnectionPool(
            settings.licensing_database_url,
            kwargs={"row_factory": dict_row},
            open=False,
        )

    attendance_pool.open(wait=True, timeout=30)

    try:
        if licensing_pool is not None:
            licensing_pool.open(wait=True, timeout=30)
            app.state.licensing_pool = licensing_pool

        app.state.pool = attendance_pool
        yield

    finally:
        if licensing_pool is not None:
            licensing_pool.close()

        attendance_pool.close()


def get_conn(request: Request) -> Iterator[psycopg.Connection[DictRow]]:
    pool: ConnectionPool[Any] = request.app.state.pool
    with pool.connection() as conn:
        yield conn


def get_licensing_conn(
    request: Request,
) -> Iterator[psycopg.Connection[DictRow]]:
    pool = getattr(request.app.state, "licensing_pool", None)

    if pool is None:
        raise RuntimeError("Licensing database is not configured")

    with pool.connection() as conn:
        yield conn


Conn = Annotated[
    psycopg.Connection[DictRow],
    Depends(get_conn),
]

LicensingConn = Annotated[
    psycopg.Connection[DictRow],
    Depends(get_licensing_conn),
]