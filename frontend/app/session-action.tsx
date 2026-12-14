"use client";

// The button for a class's attendance session: "Start session" when none is
// running, "Open session" (a link to its page) when one is. Shared by the
// course cards on the home page and the course page's instructor widget.
// POST /classes/{id}/sessions (backend/src/backend/routers/faculty.py).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { errorMessage, type FacultyClass } from "@/lib/faculty";

type StartedSession = {
  session_id: number;
  class_id: number;
  location_recorded: boolean;
};

export type Coords = { latitude: number; longitude: number; accuracy: number };

type Position = { coords: Coords } | { failure: string };

/** The instructor's position, or why we couldn't get one. */
export function getPosition(): Promise<Position> {
  if (!("geolocation" in navigator)) {
    return Promise.resolve({ failure: "This browser doesn't support location." });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          coords: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          },
        }),
      (err) =>
        resolve({
          failure:
            err.code === err.PERMISSION_DENIED
              ? "Location access was denied."
              : err.code === err.TIMEOUT
                ? "Getting your location timed out."
                : "Your location isn't available.",
        }),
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
  const [locationIssue, setLocationIssue] = useState<string | null>(null);
  // With cacheComponents, Next hides this page instead of unmounting it when we
  // navigate to the session, so `busy` would still be true on the way back.
  // Reset it when the page is hidden (node_modules/next/dist/docs/app/guides/
  // preserving-ui-state.md, "Resetting stale status messages").
  const navigating = useRef(false);
  useLayoutEffect(() => {
    return () => {
      if (navigating.current) {
        navigating.current = false;
        setBusy(false);
      }
    };
  }, []);

  // `allowNoLocation` is the instructor's explicit choice to go ahead without one.
  async function start(allowNoLocation = false) {
    setBusy(true);
    setError("");
    setLocationIssue(null);
    try {
      // The session's location is the geofence reference (#7). If we can't get
      // one, ask the instructor before starting without it.
      let coords: Coords | null = null;
      if (!allowNoLocation) {
        const position = await getPosition();
        if ("failure" in position) {
          setLocationIssue(position.failure);
          setBusy(false);
          return;
        }
        coords = position.coords;
      }
      const session = await api<StartedSession>(`/classes/${course.class_id}/sessions`, {
        method: "POST",
        body: JSON.stringify(coords ?? {}),
      });
      navigating.current = true;
      router.push(sessionHref(course.class_id, session.session_id, session.location_recorded));
      // Stay busy until the page is hidden: the button shouldn't be clickable
      // again while we navigate.
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="mt-auto flex flex-col gap-2">
      {course.open_session_id !== null ? (
        <>
          <p role="status" className="flex items-center gap-2 text-sm font-semibold">
            <span aria-hidden className="live-dot" />
            Session open
          </p>
          <Link
            href={sessionHref(course.class_id, course.open_session_id)}
            className="btn btn-dark"
          >
            Open session
          </Link>
        </>
      ) : (
        <button
          type="button"
          onClick={() => start()}
          disabled={busy}
          className={`btn ${featured ? "btn-primary" : ""}`}
        >
          {busy ? "Starting…" : "Start session"}
        </button>
      )}
      {locationIssue && (
        <div className="overlay">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="no-location-title"
            className="dialog"
          >
            <h2 id="no-location-title" className="display text-2xl">
              Couldn&apos;t get your location
            </h2>
            <p className="mt-3 text-sm">
              {locationIssue} Without it, this session has no geofence and students can check in
              from anywhere.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
              <button
                type="button"
                autoFocus
                onClick={() => start()}
                className="btn btn-primary"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => start(true)}
                className="btn"
              >
                Start without location
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLocationIssue(null)}
              className="btn btn-quiet btn-sm mt-3 w-full"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
