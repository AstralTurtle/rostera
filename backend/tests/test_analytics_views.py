"""Analytics views and their read-only role (#11, migration 000002).

Need TEST_DATABASE_URL, like test_auth_api.py. Every test runs in a
transaction that is rolled back, so nothing it adds is left behind.

Seed: class 1 (CSC 336) has students 4 pnair, 5 jlee, 6 aokafor and one
closed session (1) with pnair present, jlee flagged, aokafor absent.
Class 2 (CSC 410) has no sessions.
"""
import os
from decimal import Decimal
from pathlib import Path

import psycopg
import pytest
from psycopg.rows import dict_row

from backend.services.analytics_access import sync_analytics_access

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)

DEMO_SQL = Path(__file__).parents[1] / "db" / "04_demo_analytics.sql"


@pytest.fixture
def conn():
    with psycopg.connect(os.environ["TEST_DATABASE_URL"], row_factory=dict_row) as c:
        yield c
        c.rollback()


def add_session(conn, class_id=1, status="closed", records=()):
    """A session in `class_id`, started by mchen, with (user_id, status) records."""
    closed_at = "now()" if status == "closed" else "NULL"
    sid = conn.execute(
        f"""
        INSERT INTO attendance_sessions (class_id, started_by, closed_at, session_status)
        VALUES (%s, 1, {closed_at}, %s) RETURNING session_id
        """,
        (class_id, status),
    ).fetchone()["session_id"]
    for user_id, att in records:
        conn.execute(
            """
            INSERT INTO attendance_records (session_id, user_id, attendance_status, verified_at, flag_reason)
            VALUES (%s, %s, %s, CASE WHEN %s = 'absent' THEN NULL ELSE now() END,
                    CASE WHEN %s = 'flagged' THEN 'test' END)
            """,
            (sid, user_id, att, att, att),
        )
    return sid


# --- Numbers --------------------------------------------------------------


def test_session_summary_counts_seed_session(conn):
    row = conn.execute("SELECT * FROM analytics.session_summary WHERE session_id = 1").fetchone()
    assert (row["present"], row["flagged"], row["absent"], row["total"]) == (1, 1, 1, 3)
    # Present and flagged both count as there: 2 of 3.
    assert row["attendance_rate"] == Decimal("0.6667")
    assert row["class_name"] == "CSC 336 Database Systems"


def test_fact_has_one_row_per_record(conn):
    rows = conn.execute(
        "SELECT student_id, status, attended FROM analytics.attendance_fact"
        " WHERE session_id = 1 ORDER BY student_id"
    ).fetchall()
    assert [(r["student_id"], r["status"], r["attended"]) for r in rows] == [
        (4, "present", 1),
        (5, "flagged", 1),
        (6, "absent", 0),
    ]


def test_open_sessions_are_left_out(conn):
    sid = add_session(conn, status="open", records=[(4, "present")])
    for view in ("attendance_fact", "session_summary"):
        n = conn.execute(
            f"SELECT count(*) AS n FROM analytics.{view} WHERE session_id = %s", (sid,)
        ).fetchone()["n"]
        assert n == 0, view
    # The class totals still only cover the seed session.
    row = conn.execute("SELECT * FROM analytics.class_summary WHERE class_id = 1").fetchone()
    assert (row["closed_sessions"], row["total_records"]) == (1, 3)


def test_student_summary_across_sessions(conn):
    add_session(conn, records=[(4, "absent"), (5, "present"), (6, "absent")])
    rows = {
        r["student_id"]: r
        for r in conn.execute(
            "SELECT * FROM analytics.student_summary WHERE class_id = 1"
        ).fetchall()
    }
    assert rows[4]["sessions"] == 2
    assert (rows[4]["present"], rows[4]["absent"]) == (1, 1)
    assert rows[4]["attendance_rate"] == Decimal("0.5")
    assert rows[5]["attendance_rate"] == Decimal("1")  # flagged + present
    assert rows[6]["attendance_rate"] == Decimal("0")
    assert rows[6]["last_checked_in_at"] is None


def test_class_without_sessions_has_no_rate(conn):
    row = conn.execute("SELECT * FROM analytics.class_summary WHERE class_id = 2").fetchone()
    assert row["closed_sessions"] == 0
    assert row["total_records"] == 0
    assert row["attendance_rate"] is None


def test_closed_session_with_no_students(conn):
    sid = add_session(conn)
    row = conn.execute(
        "SELECT * FROM analytics.session_summary WHERE session_id = %s", (sid,)
    ).fetchone()
    assert row["total"] == 0
    assert row["attendance_rate"] is None


# --- Access ---------------------------------------------------------------


def test_views_expose_no_emails_or_passwords(conn):
    cols = {
        r["column_name"]
        for r in conn.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_schema = 'analytics'"
        ).fetchall()
    }
    assert cols and not cols & {"email", "password_hash"}


def test_reader_role_cannot_log_in(conn):
    row = conn.execute(
        "SELECT rolcanlogin FROM pg_roles WHERE rolname = 'analytics_reader'"
    ).fetchone()
    assert row == {"rolcanlogin": False}


VIEWS = ["attendance_fact", "session_summary", "student_summary", "class_summary"]


@pytest.mark.parametrize("view", VIEWS)
def test_reader_can_read_views_with_add_on(conn, view):
    sync_analytics_access(conn, enabled=True)
    conn.execute("SET LOCAL ROLE analytics_reader")
    conn.execute(f"SELECT * FROM analytics.{view} LIMIT 1").fetchall()


@pytest.mark.parametrize("view", VIEWS)
def test_reader_cannot_read_views_without_add_on(conn, view):
    sync_analytics_access(conn, enabled=False)
    conn.execute("SET LOCAL ROLE analytics_reader")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute(f"SELECT * FROM analytics.{view} LIMIT 1")


def test_access_can_be_turned_off_again(conn):
    sync_analytics_access(conn, enabled=True)
    sync_analytics_access(conn, enabled=False)
    row = conn.execute(
        "SELECT has_schema_privilege('analytics_reader', 'analytics', 'USAGE') AS ok"
    ).fetchone()
    assert row["ok"] is False


@pytest.mark.parametrize(
    "table", ["users", "classes", "enrollment", "attendance_sessions", "attendance_records"]
)
def test_reader_cannot_read_tables(conn, table):
    sync_analytics_access(conn, enabled=True)
    conn.execute("SET LOCAL ROLE analytics_reader")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute(f"SELECT * FROM {table} LIMIT 1")


def test_reader_cannot_change_anything(conn):
    sync_analytics_access(conn, enabled=True)
    conn.execute("SET LOCAL ROLE analytics_reader")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute("CREATE VIEW analytics.sneaky AS SELECT 1")


# --- Demo data -------------------------------------------------------------


def test_demo_data_loads_and_adds_up(conn):
    conn.execute(DEMO_SQL.read_text())

    classes = {
        r["class_id"]: r for r in conn.execute("SELECT * FROM analytics.class_summary").fetchall()
    }
    # The seed session plus ten demo weeks in CSC 336; ten weeks in CSC 410.
    assert classes[1]["closed_sessions"] == 11
    assert classes[2]["closed_sessions"] == 10
    for c in classes.values():
        assert c["present"] > 0 and c["flagged"] > 0 and c["absent"] > 0
        assert Decimal("0.5") < c["attendance_rate"] < Decimal("1")

    # Every demo session has a record for every student in the class:
    # 3 seed + 12 demo in CSC 336, 3 seed + 8 demo in CSC 410.
    totals = conn.execute(
        "SELECT class_id, min(total) AS lo, max(total) AS hi FROM analytics.session_summary"
        " WHERE session_id <> 1 GROUP BY class_id ORDER BY class_id"
    ).fetchall()
    assert [(t["class_id"], t["lo"], t["hi"]) for t in totals] == [(1, 15, 15), (2, 11, 11)]


def test_demo_data_refuses_to_load_twice(conn):
    conn.execute(DEMO_SQL.read_text())
    with pytest.raises(psycopg.errors.RaiseException):
        conn.execute(DEMO_SQL.read_text())
