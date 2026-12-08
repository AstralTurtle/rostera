# Rostera backend

FastAPI + Postgres via psycopg 3 with raw SQL (no ORM).

## Logging in locally

`docker compose up` runs three steps before the backend starts:

1. `migrate` creates or updates the tables from `migrations/`.
2. `seed` loads sample data from `db/` into an empty database. It skips if
   there are already users.
3. `backend` starts.

Every seeded user (see `db/02_seed.sql`) has the password `password`, e.g.
`mchen@example.edu` / `password`.

**Upgrading from before migrations:** a database created by the old setup
already has the tables, so `migrate` fails with "relation already exists".
Reset it once with `docker compose down -v`.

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

## Changing the database (migrations)

Tables are managed with [golang-migrate](https://github.com/golang-migrate/migrate)
and plain SQL files in `migrations/`. Never edit a migration that is already
on `main`; add a new one instead.

1. Add two files with the next number:
   - `000002_short_name.up.sql`: the change.
   - `000002_short_name.down.sql`: how to undo it.
2. Wrap each file's SQL in `BEGIN;` ... `COMMIT;`.
3. Run `docker compose up migrate`. Only the new migration runs, and existing
   data is kept.

Sample data is not a migration. Put it in `db/` instead, so real deployments
never get it. A real deployment runs `migrate`, never `seed`.

Other commands (run from the repo root):

```sh
# Undo the last migration
docker compose run --rm migrate -path=/migrations \
  -database="postgres://app:app@db:5432/app?sslmode=disable" down 1

# Show which migration the database is on
docker compose run --rm migrate -path=/migrations \
  -database="postgres://app:app@db:5432/app?sslmode=disable" version
```

**If a migration fails,** the database is marked "dirty" at that version and
`migrate` refuses to run. Fix the SQL, then tell it the last version that
worked (for example `1`) and run it again:

```sh
docker compose run --rm migrate -path=/migrations \
  -database="postgres://app:app@db:5432/app?sslmode=disable" force 1
docker compose up migrate
```

## Tests

```sh
uv run pytest                     # unit tests only; API tests are skipped

# API tests need a throwaway Postgres with the migrations and seed loaded:
scripts/test-db.sh
TEST_DATABASE_URL=postgresql://test:test@localhost:5433/test uv run pytest
scripts/test-db.sh stop
```
