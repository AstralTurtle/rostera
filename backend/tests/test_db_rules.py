"""Triggers and the close procedure from migration 000003 (#49).

These talk to the database directly, so they check the rules hold for any
writer, not just the API. Each test runs in a transaction that is rolled back.
Need TEST_DATABASE_URL, like test_auth_api.py.

Class 1 in the seed: 1 mchen instructor, 3 srivera TA, and three students:
4 pnair, 5 jlee, 6 aokafor. Seed session 1 is closed.
"""
import os
import threading

import psycopg
import pytest
from psycopg import errors
from psycopg.rows import dict_row

pytestmark = pytest.mark.skipif(
    "TEST_DATABASE_URL" not in os.environ, reason="TEST_DATABASE_URL not set"
)


@pytest.fixture
def conn():
    with psycopg.connect(os.environ["TEST_DATABASE_URL"], row_factory=dict_row) as c:
        yield c
        c.rollback()


def start(conn, started_by=1, class_id=1):
    return conn.execute(
        """
        INSERT INTO attendance_sessions (class_id, started_by)
        VALUES (%s, %s) RETURNING session_id
        """,
        (class_id, started_by),
    ).fetchone()["session_id"]


def check_in(conn, session_id, user_id, status="present", verified_at="now()"):
    reason = "test" if status == "flagged" else None
    conn.execute(
        f"""
        INSERT INTO attendance_records
            (session_id, user_id, attendance_status, verified_at, flag_reason)
        VALUES (%s, %s, %s, {verified_at}, %s)
        """,
        (session_id, user_id, status, reason),
    )


def close(conn, session_id):
    conn.execute("CALL close_attendance_session(%s)", (session_id,))


def records(conn, session_id):
    rows = conn.execute(
        "SELECT user_id, attendance_status FROM attendance_records WHERE session_id = %s",
        (session_id,),
    ).fetchall()
    return {r["user_id"]: r["attendance_status"] for r in rows}


# --- Only staff can start a session ------------------------------------------


@pytest.mark.parametrize("user_id", [1, 3])  # instructor, TA
def test_staff_can_start_a_session(conn, user_id):
    assert start(conn, started_by=user_id) > 0


def test_student_cannot_start_a_session(conn):
    with pytest.raises(errors.CheckViolation, match="not an instructor or TA"):
        start(conn, started_by=4)


def test_staff_of_another_class_counts_as_a_student(conn):
    # mchen teaches class 1 but is enrolled in class 2 as a student.
    with pytest.raises(errors.CheckViolation):
        start(conn, started_by=1, class_id=2)


def test_cannot_hand_a_session_to_a_student(conn):
    sid = start(conn)
    with pytest.raises(errors.CheckViolation):
        conn.execute(
            "UPDATE attendance_sessions SET started_by = 4 WHERE session_id = %s", (sid,)
        )


# --- No check-ins after a session closed --------------------------------------


@pytest.mark.parametrize("status", ["present", "flagged"])
def test_check_in_on_open_session_is_allowed(conn, status):
    sid = start(conn)
    check_in(conn, sid, 4, status)
    assert records(conn, sid) == {4: status}


@pytest.mark.parametrize("status", ["present", "flagged"])
def test_check_in_after_close_is_rejected(conn, status):
    sid = start(conn)
    close(conn, sid)
    conn.execute("DELETE FROM attendance_records WHERE session_id = %s AND user_id = 4", (sid,))
    with pytest.raises(errors.CheckViolation, match="is closed"):
        check_in(conn, sid, 4, status, verified_at="clock_timestamp() + interval '1 minute'")


def test_cannot_turn_absent_into_present_after_close(conn):
    sid = start(conn)
    close(conn, sid)
    with pytest.raises(errors.CheckViolation):
        conn.execute(
            """
            UPDATE attendance_records
            SET attendance_status = 'present', verified_at = clock_timestamp() + interval '1 minute'
            WHERE session_id = %s AND user_id = 4
            """,
            (sid,),
        )


def test_past_check_ins_on_closed_sessions_still_load(conn):
    # Like the seed and demo data: a closed session with check-ins from before it closed.
    sid = conn.execute(
        """
        INSERT INTO attendance_sessions (class_id, started_by, started_at, closed_at, session_status)
        VALUES (1, 1, '2026-11-20 10:00-05', '2026-11-20 10:15-05', 'closed')
        RETURNING session_id
        """
    ).fetchone()["session_id"]
    check_in(conn, sid, 4, verified_at="'2026-11-20 10:05-05'")
    check_in(conn, sid, 5, "absent", verified_at="NULL")
    assert records(conn, sid) == {4: "present", 5: "absent"}


def test_seed_session_is_unchanged(conn):
    assert records(conn, 1) == {4: "present", 5: "flagged", 6: "absent"}


# --- start_attendance_session ---------------------------------------------------


def start_proc(conn, class_id=1, started_by=1):
    return conn.execute(
        "CALL start_attendance_session(%s, %s, NULL)", (class_id, started_by)
    ).fetchone()["p_session_id"]


def test_start_opens_a_session(conn):
    sid = start_proc(conn)
    row = conn.execute(
        "SELECT class_id, started_by, session_status, closed_at "
        "FROM attendance_sessions WHERE session_id = %s",
        (sid,),
    ).fetchone()
    assert row == {"class_id": 1, "started_by": 1, "session_status": "open", "closed_at": None}


def test_start_while_a_session_is_open_fails(conn):
    start_proc(conn)
    with pytest.raises(errors.UniqueViolation, match="already has an open session"):
        start_proc(conn, started_by=3)


def test_start_after_close_works(conn):
    close(conn, start_proc(conn))
    assert start_proc(conn) > 0


def test_start_is_per_class(conn):
    start_proc(conn, class_id=1, started_by=1)
    assert start_proc(conn, class_id=2, started_by=2) > 0


def test_start_unknown_class_fails(conn):
    with pytest.raises(errors.NoDataFound, match="not found"):
        start_proc(conn, class_id=999_999)


def test_start_by_student_fails(conn):
    with pytest.raises(errors.CheckViolation):
        start_proc(conn, started_by=4)


def test_two_starts_at_once_open_only_one_session():
    """The second start waits for the first, then sees its open session."""
    url = os.environ["TEST_DATABASE_URL"]
    with psycopg.connect(url, row_factory=dict_row) as a, \
         psycopg.connect(url, row_factory=dict_row) as b:
        sid = start_proc(a)  # a holds the class lock until it commits
        b.execute("SET lock_timeout = '5s'")
        result = {}

        def second():
            try:
                start_proc(b, started_by=3)
                result["second"] = "started"
            except errors.UniqueViolation:
                result["second"] = "conflict"
            finally:
                b.rollback()

        t = threading.Thread(target=second)
        t.start()
        t.join(0.5)
        assert t.is_alive(), "the second start should be waiting for the first"
        a.commit()
        t.join(5)
        try:
            assert result == {"second": "conflict"}
        finally:
            a.execute("DELETE FROM attendance_sessions WHERE session_id = %s", (sid,))
            a.commit()


def test_analytics_reader_cannot_start_sessions(conn):
    assert conn.execute(
        "SELECT has_function_privilege('analytics_reader', "
        "'start_attendance_session(integer, integer, integer)', 'EXECUTE') AS ok"
    ).fetchone()["ok"] is False


# --- close_attendance_session ---------------------------------------------------


def test_close_marks_everyone_else_absent(conn):
    sid = start(conn)
    check_in(conn, sid, 4)
    check_in(conn, sid, 5, "flagged")
    close(conn, sid)

    session = conn.execute(
        "SELECT session_status, closed_at FROM attendance_sessions WHERE session_id = %s",
        (sid,),
    ).fetchone()
    assert session["session_status"] == "closed"
    assert session["closed_at"] is not None
    # Staff (1 and 3) get no record; existing check-ins are kept.
    assert records(conn, sid) == {4: "present", 5: "flagged", 6: "absent"}


def test_close_twice_fails(conn):
    sid = start(conn)
    close(conn, sid)
    with pytest.raises(errors.ObjectNotInPrerequisiteState, match="already closed"):
        close(conn, sid)


def test_close_unknown_session_fails(conn):
    with pytest.raises(errors.NoDataFound, match="not found"):
        close(conn, 999_999)


def test_failed_close_saves_nothing(conn):
    """If saving the absences fails, the session must stay open."""
    sid = start(conn)
    conn.commit()  # keep the session past the failure below
    try:
        # Make the absent insert fail. Rolled back with the failed close.
        conn.execute(
            """
            CREATE FUNCTION pg_temp.fail_absent() RETURNS trigger LANGUAGE plpgsql AS
                $$ BEGIN RAISE EXCEPTION 'boom'; END $$;
            CREATE TRIGGER fail_absent BEFORE INSERT ON attendance_records
                FOR EACH ROW WHEN (NEW.attendance_status = 'absent')
                EXECUTE FUNCTION pg_temp.fail_absent();
            """
        )
        with pytest.raises(errors.RaiseException, match="boom"):
            close(conn, sid)
        conn.rollback()

        status = conn.execute(
            "SELECT session_status FROM attendance_sessions WHERE session_id = %s", (sid,)
        ).fetchone()["session_status"]
        assert status == "open"
        assert records(conn, sid) == {}
    finally:
        conn.rollback()
        conn.execute("DELETE FROM attendance_sessions WHERE session_id = %s", (sid,))
        conn.commit()


def test_analytics_reader_cannot_close_sessions(conn):
    assert conn.execute(
        "SELECT has_function_privilege('analytics_reader', "
        "'close_attendance_session(integer)', 'EXECUTE') AS ok"
    ).fetchone()["ok"] is False
