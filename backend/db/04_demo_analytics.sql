-- Demo data for the analytics dashboard (#11). Optional, never loaded by the
-- seed step: load it by hand into a dev database that already has the seed.
--
--   docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 --single-transaction' < backend/db/04_demo_analytics.sql
--
-- Adds 12 demo students and ten weekly closed sessions per class (fall 2026),
-- with a believable mix of present, flagged and absent. The mix comes from a
-- hash of the session and student, so every load gives the same numbers.
-- A few students attend less as the term goes on, so trends show up.
-- Demo students can't log in (their password hash isn't a real hash).

DO $$
BEGIN
    IF EXISTS (SELECT FROM users WHERE email = 'demo01@example.edu') THEN
        RAISE EXCEPTION 'Demo analytics data is already loaded';
    END IF;
END
$$;

INSERT INTO users (full_name, email, password_hash) VALUES
    ('Ava Thompson',     'demo01@example.edu', 'demo-no-login'),
    ('Noah Martinez',    'demo02@example.edu', 'demo-no-login'),
    ('Mia Johnson',      'demo03@example.edu', 'demo-no-login'),
    ('Ethan Kim',        'demo04@example.edu', 'demo-no-login'),
    ('Sofia Hernandez',  'demo05@example.edu', 'demo-no-login'),
    ('Liam Patel',       'demo06@example.edu', 'demo-no-login'),
    ('Zara Ahmed',       'demo07@example.edu', 'demo-no-login'),
    ('Lucas Brown',      'demo08@example.edu', 'demo-no-login'),
    ('Chloe Nguyen',     'demo09@example.edu', 'demo-no-login'),
    ('Omar Haddad',      'demo10@example.edu', 'demo-no-login'),
    ('Grace Wilson',     'demo11@example.edu', 'demo-no-login'),
    ('Daniel Rossi',     'demo12@example.edu', 'demo-no-login');

-- All 12 take CSC 336; the first 8 also take CSC 410.
INSERT INTO enrollment (class_id, user_id, role)
SELECT 1, user_id, 'student' FROM users WHERE email LIKE 'demo__@example.edu'
UNION ALL
SELECT 2, user_id, 'student' FROM users
WHERE email LIKE 'demo__@example.edu' AND email <= 'demo08@example.edu';

-- Ten weekly sessions per class, from Sep 8 (CSC 336) and Sep 10 (CSC 410),
-- each started by the class's instructor and closed 15 minutes later. Then
-- one record for every student enrolled in that class.
WITH new_sessions AS (
    INSERT INTO attendance_sessions (class_id, started_by, started_at, closed_at, session_status)
    SELECT
        cls.class_id,
        cls.instructor_id,
        cls.first_day + (week * interval '7 days'),
        cls.first_day + (week * interval '7 days') + interval '15 minutes',
        'closed'
    FROM (VALUES
            (1, 1, timestamptz '2026-09-08 10:00-04'),
            (2, 2, timestamptz '2026-09-10 14:00-04')
         ) AS cls (class_id, instructor_id, first_day)
    CROSS JOIN generate_series(0, 9) AS week
    RETURNING session_id, class_id, started_at
),
draws AS (
    SELECT
        s.session_id,
        s.started_at,
        e.user_id,
        -- 0 for the first week of the class, 9 for the last.
        floor(extract(epoch FROM s.started_at - min(s.started_at) OVER (PARTITION BY s.class_id)) / 604800) AS week,
        -- A repeatable "random" number in [0, 1) for this student and session.
        (abs(hashtext(s.session_id || '-' || e.user_id)) % 1000) / 1000.0 AS r
    FROM new_sessions s
    JOIN enrollment e ON e.class_id = s.class_id AND e.role = 'student'
),
chances AS (
    SELECT
        d.*,
        -- How likely this student is to be there: 0.97 down to 0.61 depending
        -- on the student, and every fifth student slips 4 points a week.
        0.97 - (d.user_id % 7) * 0.06
             - CASE WHEN d.user_id % 5 = 0 THEN d.week * 0.04 ELSE 0 END AS p_there
    FROM draws d
)
INSERT INTO attendance_records (session_id, user_id, attendance_status, verified_at, flag_reason)
SELECT
    session_id,
    user_id,
    status,
    CASE WHEN status = 'absent' THEN NULL
         ELSE started_at + (r * interval '10 minutes') END,
    CASE WHEN status <> 'flagged' THEN NULL
         -- The flag_reason codes the geofence check (#7) saves.
         ELSE (ARRAY[
                  'outside_geofence',
                  'student_location_unavailable',
                  'instructor_location_unavailable'
              ])[1 + (abs(hashtext(session_id || 'reason' || user_id)) % 3)] END
FROM (
    SELECT
        c.*,
        CASE
            WHEN r < p_there * 0.9 THEN 'present'
            WHEN r < p_there       THEN 'flagged'
            ELSE 'absent'
        END AS status
    FROM chances c
) AS decided;
