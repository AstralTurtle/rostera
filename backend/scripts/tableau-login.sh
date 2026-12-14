#!/bin/sh
# Creates (or resets the password of) a read-only database login for Tableau
# (#11). The login is a member of analytics_reader, so it can read the
# `analytics` views and nothing else, and only while the license includes the
# analytics add-on. Run from the repo root while `docker compose up` is running:
#
#   backend/scripts/tableau-login.sh            login named "tableau"
#   backend/scripts/tableau-login.sh my_name    another login name
#
# It asks for the password, so it never ends up in a file or the shell history.
set -eu

NAME=${1:-tableau}

case "$NAME" in
    *[!a-z0-9_]* | "")
        echo "Use lowercase letters, digits and _ for the login name." >&2
        exit 1
        ;;
esac

printf "Password for %s (at least 12 characters): " "$NAME"
# Hide the typing when run in a terminal (stty fails harmlessly when the
# password is piped in instead).
stty -echo 2>/dev/null || true
read -r PASSWORD
stty echo 2>/dev/null || true
echo
if [ "${#PASSWORD}" -lt 12 ]; then
    echo "The password must be at least 12 characters." >&2
    exit 1
fi

# psql fills in :'name' and :'pw' with proper quoting. \gexec runs the CREATE
# only when the login doesn't exist yet.
docker compose exec -T db sh -c \
    'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -v name="$1" -v pw="$2"' \
    sh "$NAME" "$PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'name')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'name') \gexec
ALTER ROLE :"name" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'pw';
GRANT analytics_reader TO :"name";
SQL

echo "Login \"$NAME\" is ready. It can read only the analytics views."
