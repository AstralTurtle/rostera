"""In-process "something changed" fan-out for the live WebSocket routes.

Routes call `hub.publish(topic)` after they commit; every WebSocket
subscribed to that topic is nudged and its page refetches over REST. Nothing
but the nudge goes over the socket, so permissions and the response shape stay
in the REST routes.

Like helpers.codes and helpers.locations this lives in this process's memory,
so it assumes the API runs as one process (as the Dockerfile does).
"""
import asyncio
import threading
from collections.abc import Iterable, Iterator
from contextlib import contextmanager


def session_topic(session_id: int) -> str:
    """Check-ins to, and closing of, one session (the instructor's live page)."""
    return f"session:{session_id}"


def class_topic(class_id: int) -> str:
    """A session being started or closed in a class (the students' pages)."""
    return f"class:{class_id}"


class Subscription:
    def __init__(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop
        # Set means "changed since you last looked". Several publishes before
        # the socket sends collapse into one nudge.
        self.changed = asyncio.Event()


class Hub:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscriptions: dict[str, set[Subscription]] = {}

    @contextmanager
    def subscribe(self, topics: Iterable[str]) -> Iterator[Subscription]:
        """Call from the event loop that will wait on the subscription."""
        topics = list(topics)
        sub = Subscription(asyncio.get_running_loop())
        with self._lock:
            for topic in topics:
                self._subscriptions.setdefault(topic, set()).add(sub)
        try:
            yield sub
        finally:
            with self._lock:
                for topic in topics:
                    subs = self._subscriptions.get(topic)
                    if subs is not None:
                        subs.discard(sub)
                        if not subs:
                            del self._subscriptions[topic]

    def publish(self, *topics: str) -> None:
        """Nudge everyone subscribed to any of `topics`.

        Safe from any thread: the sync route handlers run in a thread pool.
        Call it after the commit, so a page that refetches sees the change.
        """
        with self._lock:
            targets = {s for t in topics for s in self._subscriptions.get(t, ())}
        for sub in targets:
            try:
                sub.loop.call_soon_threadsafe(sub.changed.set)
            except RuntimeError:  # that socket's event loop has shut down
                pass


hub = Hub()
