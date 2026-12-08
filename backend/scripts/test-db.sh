#!/bin/sh
# Starts a throwaway Postgres for the API tests on port 5433, applies the
# migrations and loads the sample data, the same way docker compose does.
#
#   backend/scripts/test-db.sh        start it (replaces an old one)
#   backend/scripts/test-db.sh stop   remove it
set -eu

NAME=rostera-test-db
NETWORK=rostera-test-net
PORT=5433
BACKEND_DIR="$(cd "$(dirname "$0")/.." && pwd)"
MIGRATE_IMAGE=migrate/migrate:v4.18.3

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker network rm "$NETWORK" >/dev/null 2>&1 || true
if [ "${1:-}" = stop ]; then
    echo "Test database removed."
    exit 0
fi

docker network create "$NETWORK" >/dev/null
docker run -d --rm --name "$NAME" --network "$NETWORK" -p "$PORT:5432" \
    -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=test \
    postgres:16-alpine >/dev/null

printf "Waiting for Postgres"
until docker exec "$NAME" pg_isready -q -h 127.0.0.1 -U test -d test; do
    printf "."
    sleep 1
done
echo

docker run --rm --network "$NETWORK" -v "$BACKEND_DIR/migrations:/migrations:ro" \
    "$MIGRATE_IMAGE" -path=/migrations \
    -database="postgres://test:test@$NAME:5432/test?sslmode=disable" up

docker exec -i "$NAME" psql -q -U test -d test -v ON_ERROR_STOP=1 \
    --single-transaction -f - < "$BACKEND_DIR/db/02_seed.sql"
docker exec -i "$NAME" psql -q -U test -d test -v ON_ERROR_STOP=1 \
    --single-transaction -f - < "$BACKEND_DIR/db/03_dev_passwords.sql"

echo "Ready. Run the tests with:"
echo "  TEST_DATABASE_URL=postgresql://test:test@localhost:$PORT/test uv run pytest"
