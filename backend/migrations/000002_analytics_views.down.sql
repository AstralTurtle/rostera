-- Undo migration 000002: remove the analytics views and their read-only role.

BEGIN;

DROP SCHEMA IF EXISTS analytics CASCADE;

-- Logins made with IN ROLE analytics_reader (e.g. a Tableau login) lose the
-- membership but are not removed; drop those by hand if they're no longer needed.
-- This fails if another database on the same server still grants it something.
DROP ROLE IF EXISTS analytics_reader;

COMMIT;
