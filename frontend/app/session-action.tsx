"use client";

// The button for a class's attendance session: "Start session" when none is
// running, "Open session" (a link to its page) when one is. Shared by the
// course cards on the home page and the course page's instructor widget.
// POST /classes/{id}/sessions (backend/src/backend/routers/faculty.py).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { errorMessage, type FacultyClass } from "@/lib/faculty";

type StartedSession = {
  session_id: number;
  class_id: number;
  location_recorded: boolean;
};

type Coords = { latitude: number; longitude: number; accuracy: number };

/** The instructor's position, or null if unavailable, denied or too slow. */
function getPosition(): Promise<Coords | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  });
}

/** Where a session lives. `located=0` makes its page say no location was recorded. */
function sessionHref(classId: number, sessionId: number, located = true): string {
  const base = `/classes/${classId}/sessions/${sessionId}`;
  return located ? base : `${base}?located=0`;
}

export function SessionAction({
  course,
  featured = true,
}: {
  course: FacultyClass;
  featured?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      // The session's location is the geofence reference (#7). If we can't get
      // one the session still starts, and its page says so.
      const position = await getPosition();
      const session = await api<StartedSession>(`/classes/${course.class_id}/sessions`, {
        method: "POST",
        body: JSON.stringify(position ?? {}),
      });
      router.push(sessionHref(course.class_id, session.session_id, session.location_recorded));
      // Stay busy: the button shouldn't be clickable again while we navigate.
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="mt-auto flex flex-col gap-2">
      {course.open_session_id !== null ? (
        <>
          <p role="status" className="text-sm font-medium text-accent">
            Session open
          </p>
          <Link
            href={sessionHref(course.class_id, course.open_session_id)}
            className="rounded-md bg-accent px-4 py-2 text-center text-sm font-semibold text-accent-foreground"
          >
            Open session
          </Link>
        </>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className={`rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
            featured
              ? "bg-accent text-accent-foreground"
              : "border border-black/25 dark:border-white/30"
          }`}
        >
          {busy ? "Starting…" : "Start session"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
