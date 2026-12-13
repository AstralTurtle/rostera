-- Undo migration 000003: remove the triggers and the session procedures.

BEGIN;

DROP PROCEDURE IF EXISTS close_attendance_session(INTEGER);
DROP PROCEDURE IF EXISTS start_attendance_session(INTEGER, INTEGER, INTEGER);

DROP TRIGGER IF EXISTS attendance_records_session_open ON attendance_records;
DROP FUNCTION IF EXISTS check_record_session_open();

DROP TRIGGER IF EXISTS attendance_sessions_started_by_staff ON attendance_sessions;
DROP FUNCTION IF EXISTS check_session_started_by_staff();

COMMIT;
