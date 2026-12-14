-- Migration 000002: read-only views for the Tableau dashboard (#11).
--
-- The views live in their own schema, `analytics`. The analytics_reader role
-- can read these views and nothing else, and only while the institution's
-- license includes the analytics add-on (see the grants at the end). A view runs with its owner's rights,
-- so a reader gets the summaries without any access to the tables behind them
-- (users.password_hash, emails, the raw attendance tables).
--
-- Only closed sessions are counted. An open session has no absent rows yet,
-- so its rates would be too high.
--
-- Attendance rate = (present + flagged) / all records, the same way the
-- session page counts "checked in" (#5). Flagged also has its own column.
--
-- No table changes.

BEGIN;

-- Roles belong to the whole Postgres server, not one database, so another
-- database on the same server may already have created it.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'analytics_reader') THEN
        CREATE ROLE analytics_reader NOLOGIN;
    END IF;
END
$$;

CREATE SCHEMA analytics;

-- One row per student per closed session. The shape Tableau works with best:
-- every chart can be built from this one view.
CREATE VIEW analytics.attendance_fact AS
SELECT
    r.session_id,
    s.class_id,
    c.class_name,
    c.section,
    s.started_at,
    s.closed_at,
    r.user_id   AS student_id,
    u.full_name AS student_name,
    r.attendance_status AS status,
    r.verified_at,
    r.flag_reason,
    -- 1 if the student counts as there (present or flagged), else 0. Its
    -- average over any group of rows is that group's attendance rate.
    (r.attendance_status IN ('present', 'flagged'))::int AS attended
FROM attendance_records r
JOIN attendance_sessions s ON s.session_id = r.session_id
JOIN classes c ON c.class_id = s.class_id
JOIN users u ON u.user_id = r.user_id
WHERE s.session_status = 'closed';

-- One row per closed session. A session with no students has total 0 and no rate.
CREATE VIEW analytics.session_summary AS
SELECT
    s.session_id,
    s.class_id,
    c.class_name,
    c.section,
    s.started_at,
    s.closed_at,
    count(f.student_id) FILTER (WHERE f.status = 'present') AS present,
    count(f.student_id) FILTER (WHERE f.status = 'flagged') AS flagged,
    count(f.student_id) FILTER (WHERE f.status = 'absent')  AS absent,
    count(f.student_id) AS total,
    round(avg(f.attended), 4) AS attendance_rate
FROM attendance_sessions s
JOIN classes c ON c.class_id = s.class_id
LEFT JOIN analytics.attendance_fact f ON f.session_id = s.session_id
WHERE s.session_status = 'closed'
GROUP BY s.session_id, s.class_id, c.class_name, c.section, s.started_at, s.closed_at;

-- One row per student per class, over that class's closed sessions.
CREATE VIEW analytics.student_summary AS
SELECT
    f.class_id,
    f.class_name,
    f.section,
    f.student_id,
    f.student_name,
    count(*) AS sessions,
    count(*) FILTER (WHERE f.status = 'present') AS present,
    count(*) FILTER (WHERE f.status = 'flagged') AS flagged,
    count(*) FILTER (WHERE f.status = 'absent')  AS absent,
    round(avg(f.attended), 4) AS attendance_rate,
    max(f.verified_at) AS last_checked_in_at
FROM analytics.attendance_fact f
GROUP BY f.class_id, f.class_name, f.section, f.student_id, f.student_name;

-- One row per class, including classes with no closed sessions yet (rate empty).
CREATE VIEW analytics.class_summary AS
SELECT
    c.class_id,
    c.class_name,
    c.section,
    count(DISTINCT f.session_id) AS closed_sessions,
    count(f.student_id) FILTER (WHERE f.status = 'present') AS present,
    count(f.student_id) FILTER (WHERE f.status = 'flagged') AS flagged,
    count(f.student_id) FILTER (WHERE f.status = 'absent')  AS absent,
    count(f.student_id) AS total_records,
    round(avg(f.attended), 4) AS attendance_rate,
    min(f.started_at) AS first_session_at,
    max(f.started_at) AS last_session_at
FROM classes c
LEFT JOIN analytics.attendance_fact f ON f.class_id = c.class_id
GROUP BY c.class_id, c.class_name, c.section;

-- SELECT only. USAGE on the schema, which the reader also needs, is granted
-- by the API at startup when the license includes the analytics add-on, and
-- revoked when it doesn't (services/analytics_access.py).
GRANT SELECT ON ALL TABLES IN SCHEMA analytics TO analytics_reader;

COMMIT;
