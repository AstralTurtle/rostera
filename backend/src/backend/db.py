"""Postgres access with psycopg 3 and raw SQL (the project rules out ORMs).

The app holds one connection pool. Routes take a connection with
`conn: Conn` and run SQL on it. Rows come back as dicts. The `with`
block in get_conn commits when the request succeeds and rolls back if
it raises.
"""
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
    pool = ConnectionPool(
        get_settings().database_url,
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


Conn = Annotated[psycopg.Connection[DictRow], Depends(get_conn)]
