# Rostera backend

FastAPI + Postgres via psycopg 3 with raw SQL (no ORM).

## Logging in locally

`docker compose up` loads `db/*.sql` into a fresh database. Every seeded user
(see `db/02_seed.sql`) has the password `password`, e.g.
`mchen@example.edu` / `password`.

Try it at http://localhost:8000/docs: click **Authorize**, enter an email as
the username, then call `GET /auth/me`.

## Using auth in a route

```python
from typing import Annotated
from fastapi import Depends
from backend.auth import ClassMember, CurrentUserDep, require_class_role
from backend.db import Conn

@router.get("/something")
def any_logged_in_user(user: CurrentUserDep): ...

@router.post("/classes/{class_id}/sessions")
def staff_only(
    member: Annotated[ClassMember, Depends(require_class_role("instructor", "ta"))],
    conn: Conn,
): ...
```

Roles are per class (`enrollment.role`), so there is no global "faculty"
check. `require_class_role` returns 401 if not logged in, 403 if the user
isn't in that class with one of the given roles.

## Tests

```sh
uv run pytest                     # unit tests only; API tests are skipped

# API tests need a throwaway Postgres with the schema and seed loaded:
docker run -d --rm --name rostera-test-db -p 5433:5432 \
  -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=test \
  -v "$PWD/db:/docker-entrypoint-initdb.d:ro" postgres:16-alpine
TEST_DATABASE_URL=postgresql://test:test@localhost:5433/test uv run pytest
docker stop rostera-test-db
```
