-- Undo migration 000001: drop the attendance tables (and all their data).

BEGIN;

DROP TABLE IF EXISTS attendance_records;
DROP TABLE IF EXISTS attendance_sessions;
DROP TABLE IF EXISTS enrollment;
DROP TABLE IF EXISTS classes;
DROP TABLE IF EXISTS users;

COMMIT;
