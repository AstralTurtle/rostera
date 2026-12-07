"""WebSockets that tell a page to refetch (replaces polling, #5).

    WS /classes/{class_id}/sessions/{session_id}/live   staff: check-ins, close
    WS /student/live                                     students: a session
                                                         starting or closing

Browsers can't set an Authorization header on a WebSocket, and a token in the
URL ends up in logs. So the client connects, then sends its login token as the
first message: {"token": "..."}. The server answers {"type": "ready"} once
it is subscribed, then {"type": "changed"} whenever the page should refetch
(the matching REST route has the data). The client should also refetch on
"ready", to cover the gap before it was subscribed, and on reconnecting.

Closed with an application code when refused (the browser sees the code):
4401 not logged in, 4403 no access to this class, 4404 no such session.
"""
import asyncio
import contextlib
from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool

from backend.helpers.live import class_topic, hub, session_topic
from backend.security import decode_access_token

router = APIRouter(tags=["live"])

UNAUTHORIZED, FORBIDDEN, NOT_FOUND = 4401, 4403, 4404

# How long a new socket has to send its token.
AUTH_TIMEOUT_SECONDS = 10


class Denied(Exception):
    def __init__(self, code: int) -> None:
        self.code = code


def _user_id(conn: Any, token: str) -> int:
    user_id = decode_access_token(token)
    if user_id is None:
        raise Denied(UNAUTHORIZED)
    # Same as auth.get_current_user: a deleted account stops working at once.
    row = conn.execute(
        "SELECT 1 FROM users WHERE user_id = %s", (user_id,)
    ).fetchone()
    if row is None:
        raise Denied(UNAUTHORIZED)
    return user_id


async def _serve(ws: WebSocket, authorize: Callable[[str], list[str]]) -> None:
    """Authenticate, subscribe to the topics `authorize` returns, push nudges."""
    # Accept before authenticating so a refusal can carry a close code.
    await ws.accept()
    try:
        first = await asyncio.wait_for(ws.receive_json(), AUTH_TIMEOUT_SECONDS)
        token = first["token"]
        if not isinstance(token, str):
            raise ValueError("token must be a string")
    except WebSocketDisconnect:
        return
    except (TimeoutError, ValueError, KeyError, TypeError):
        await ws.close(UNAUTHORIZED)
        return

    try:
        topics = await run_in_threadpool(authorize, token)
    except Denied as denied:
        await ws.close(denied.code)
        return

    async def drain() -> None:
        # Nothing is expected from the client; reading is how we notice it left.
        while (await ws.receive())["type"] == "websocket.receive":
            pass

    async def push() -> None:
        while True:
            await sub.changed.wait()
            sub.changed.clear()
            await ws.send_json({"type": "changed"})

    with hub.subscribe(topics) as sub:
        # After subscribing, so nothing published from here on is missed.
        await ws.send_json({"type": "ready"})
        tasks = [asyncio.create_task(drain()), asyncio.create_task(push())]
        try:
            await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for task in tasks:
                task.cancel()
            # A send to a socket that already went away raises; that's fine.
            await asyncio.gather(*tasks, return_exceptions=True)
    with contextlib.suppress(Exception):  # already closed by the client
        await ws.close()


@router.websocket("/classes/{class_id}/sessions/{session_id}/live")
async def session_live(ws: WebSocket, class_id: int, session_id: int) -> None:
    """For the instructor or TA watching one session."""
    pool = ws.app.state.pool

    def authorize(token: str) -> list[str]:
        with pool.connection() as conn:
            user_id = _user_id(conn, token)
            # Same rule as StaffDep.
            member = conn.execute(
                "SELECT role FROM enrollment WHERE class_id = %s AND user_id = %s",
                (class_id, user_id),
            ).fetchone()
            if member is None or member["role"] not in ("instructor", "ta"):
                raise Denied(FORBIDDEN)
            found = conn.execute(
                "SELECT 1 FROM attendance_sessions "
                "WHERE session_id = %s AND class_id = %s",
                (session_id, class_id),
            ).fetchone()
            if found is None:
                raise Denied(NOT_FOUND)
        return [session_topic(session_id)]

    await _serve(ws, authorize)


@router.websocket("/student/live")
async def student_live(ws: WebSocket) -> None:
    """For a student: sessions starting or closing in the classes they take."""
    pool = ws.app.state.pool

    def authorize(token: str) -> list[str]:
        with pool.connection() as conn:
            user_id = _user_id(conn, token)
            rows = conn.execute(
                "SELECT class_id FROM enrollment "
                "WHERE user_id = %s AND role = 'student'",
                (user_id,),
            ).fetchall()
        return [class_topic(r["class_id"]) for r in rows]

    await _serve(ws, authorize)
