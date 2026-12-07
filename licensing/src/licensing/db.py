"""Database connection management for the licensing service."""

from collections.abc import Iterator
from contextlib import asynccontextmanager
from typing import Annotated, Any

import psycopg
from fastapi import Depends, FastAPI, Request
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool

from licensing.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    pool = ConnectionPool(
        settings.database_url,
        kwargs={"row_factory": dict_row},
        open=False,
    )
    pool.open(wait=True, timeout=30)

    app.state.pool = pool
    try:
        yield
    finally:
        pool.close()


def get_conn(request: Request) -> Iterator[psycopg.Connection[DictRow]]:
    pool: ConnectionPool[Any] = request.app.state.pool
    with pool.connection() as conn:
        yield conn


LicensingConn = Annotated[
    psycopg.Connection[DictRow],
    Depends(get_conn),
]
