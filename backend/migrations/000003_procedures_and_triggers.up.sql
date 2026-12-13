-- Migration 000003: business rules enforced by the database (#49).
--
-- Two rules used to live only in the API. Moving them here means they hold
-- for anything that writes to the database, not just the API:
--
--   1. Only an instructor or TA of a class can start a session in it.
--   2. A student can only be marked present or flagged while the session is
--      open (a check-in can't be added after the session closed).
--
-- Closing a session (mark it closed, then save everyone who didn't check in
-- as absent) is now one stored procedure, close_attendance_session.

BEGIN;

-- 1. Only course staff can start a session -----------------------------------
--
-- attendance_sessions already has a foreign key to enrollment (class_id,
-- user_id), so started_by must be a member of the class. A foreign key can't
-- look at the role column, so this trigger checks that the member is an
-- instructor or TA.

CREATE FUNCTION check_session_started_by_staff() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM enrollment
        WHERE class_id = NEW.class_id
          AND user_id = NEW.started_by
          AND role IN ('instructor', 'ta')
    ) THEN
        -- 23514 is check_violation: the row breaks a rule of the table.
        RAISE EXCEPTION 'user % is not an instructor or TA of class %',
            NEW.started_by, NEW.class_id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER attendance_sessions_started_by_staff
    BEFORE INSERT OR UPDATE OF class_id, started_by ON attendance_sessions
    FOR EACH ROW
    EXECUTE FUNCTION check_session_started_by_staff();

-- 2. No check-ins after a session closed --------------------------------------
--
-- A present or flagged record is allowed while the session is open. Once it
-- is closed, only records verified before it closed are allowed, which keeps
-- the seed and demo data (past sessions with their check-ins) loading.
-- Absent records are always allowed: closing a session saves them.

CREATE FUNCTION check_record_session_open() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    s attendance_sessions%ROWTYPE;
BEGIN
    IF NEW.attendance_status = 'absent' THEN
        RETURN NEW;
    END IF;

    SELECT * INTO s FROM attendance_sessions WHERE session_id = NEW.session_id;

    -- A missing session is left to the foreign key, which reports it.
    IF FOUND AND s.session_status = 'closed'
       AND (NEW.verified_at IS NULL OR NEW.verified_at > s.closed_at) THEN
        RAISE EXCEPTION 'session % is closed', NEW.session_id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER attendance_records_session_open
    BEFORE INSERT OR UPDATE ON attendance_records
    FOR EACH ROW
    EXECUTE FUNCTION check_record_session_open();

-- 3. Close a session -------------------------------------------------------------
--
-- Runs inside the caller's transaction, so both steps are saved together or
-- not at all. The status check is part of the UPDATE, so if two requests try
-- to close the same session, the second waits for the first and then fails.
-- Errors:
--   P0002 (no_data_found)                     the session doesn't exist
--   55000 (object_not_in_prerequisite_state)  the session is already closed

CREATE PROCEDURE close_attendance_session(p_session_id INTEGER)
LANGUAGE plpgsql AS $$
DECLARE
    v_class_id INTEGER;
BEGIN
    UPDATE attendance_sessions
    SET session_status = 'closed', closed_at = now()
    WHERE session_id = p_session_id AND session_status = 'open'
    RETURNING class_id INTO v_class_id;

    IF NOT FOUND THEN
        IF EXISTS (SELECT 1 FROM attendance_sessions WHERE session_id = p_session_id) THEN
            RAISE EXCEPTION 'session % is already closed', p_session_id
                USING ERRCODE = '55000';
        END IF;
        RAISE EXCEPTION 'session % not found', p_session_id
            USING ERRCODE = 'P0002';
    END IF;

    -- Every enrolled student without a record is saved as absent.
    INSERT INTO attendance_records (session_id, user_id, attendance_status)
    SELECT p_session_id, user_id, 'absent'
    FROM enrollment
    WHERE class_id = v_class_id AND role = 'student'
    ON CONFLICT (session_id, user_id) DO NOTHING;
END;
$$;

-- Only the app's own login (the owner) may close sessions. By default every
-- role can execute a new procedure, including the read-only analytics_reader.
REVOKE ALL ON PROCEDURE close_attendance_session(INTEGER) FROM PUBLIC;

COMMIT;
