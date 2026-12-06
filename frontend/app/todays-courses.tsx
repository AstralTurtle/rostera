"use client";

// Faculty home: one card per class the user teaches, with a Start session
// button. Backed by GET /faculty/classes and POST /classes/{id}/sessions
// (backend/src/backend/routers/faculty.py).

import { useEffect, useState } from "react";
import { api, ApiError, useHasToken } from "@/lib/api";

type FacultyClass = {
  class_id: number;
  class_name: string;
  section: string;
  role: "instructor" | "ta" | "student";
  open_session_id: number | null;
};

type StartedSession = {
  session_id: number;
  code: string;
  location_recorded: boolean;
};

type Coords = { latitude: number; longitude: number; accuracy: number };

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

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

export function TodaysCourses() {
  const [classes, setClasses] = useState<FacultyClass[] | null>(null);
  const [error, setError] = useState("");
  // The token is in localStorage, which the server render can't see: null
  // there (and while hydrating), then true/false.
  const hasToken = useHasToken();
  const [rejected, setRejected] = useState(false);
  const signedIn = hasToken === null ? null : hasToken && !rejected;
  // Sessions started from this page, by class_id, so the code stays visible.
  const [started, setStarted] = useState<Record<number, StartedSession>>({});

  // Bump to refetch (after starting a session, or on "Try again").
  const [reloads, setReloads] = useState(0);
  const reload = () => setReloads((n) => n + 1);

  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    api<FacultyClass[]>("/faculty/classes")
      .then((list) => {
        if (stale) return;
        setError("");
        setClasses(list);
      })
      .catch((e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) setRejected(true);
        else setError(errorMessage(e));
      });
    return () => {
      stale = true;
    };
  }, [hasToken, reloads]);

  if (signedIn === null) return <p role="status">Loading…</p>;
  if (!signedIn) return <p role="status">Sign in to see your courses.</p>;
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>Couldn&apos;t load your courses: {error}</p>
        <button type="button" onClick={reload} className="rounded border px-3 py-1.5 text-sm">
          Try again
        </button>
      </div>
    );
  }
  if (classes === null) return <p role="status">Loading your courses…</p>;
  if (classes.length === 0) return <p role="status">You don&apos;t teach any courses.</p>;

  // The class to start next: one that's already running, else the first.
  const featuredId = (classes.find((c) => c.open_session_id !== null) ?? classes[0]).class_id;

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {classes.map((c) => (
        <CourseCard
          key={c.class_id}
          course={c}
          featured={c.class_id === featuredId}
          started={started[c.class_id]}
          onStarted={(s) => {
            setStarted((prev) => ({ ...prev, [c.class_id]: s }));
            reload();
          }}
        />
      ))}
    </ul>
  );
}

/** "CSC 336 Database Systems" -> code "CSC 336", title "Database Systems". */
function splitName(name: string): { code: string | null; title: string } {
  const m = name.match(/^([A-Za-z]{2,5}\s?\d{2,4}[A-Za-z]?)\s+(.+)$/);
  return m ? { code: m[1], title: m[2] } : { code: null, title: name };
}

function CourseCard({
  course,
  featured,
  started,
  onStarted,
}: {
  course: FacultyClass;
  featured: boolean;
  started: StartedSession | undefined;
  onStarted: (s: StartedSession) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isOpen = course.open_session_id !== null;

  async function start() {
    setBusy(true);
    setError("");
    try {
      // The session's location is the geofence reference (#7). If we can't get
      // one the session still starts, and the card says so.
      const position = await getPosition();
      const session = await api<StartedSession & { class_id: number }>(
        `/classes/${course.class_id}/sessions`,
        { method: "POST", body: JSON.stringify(position ?? {}) },
      );
      onStarted(session);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const { code, title } = splitName(course.class_name);

  return (
    <li
      className={`flex flex-col gap-4 rounded-xl border p-5 ${
        featured
          ? "border-accent bg-accent/5"
          : "border-black/15 bg-black/[0.02] dark:border-white/20 dark:bg-white/[0.03]"
      }`}
    >
      <div className="flex flex-col gap-1">
        {code && <p className="text-sm font-semibold text-accent">{code}</p>}
        <h2 className="text-xl font-bold leading-tight">{title}</h2>
        <p className="text-sm opacity-70">
          Section {course.section} · {course.role === "ta" ? "TA" : "Instructor"}
        </p>
      </div>

      {isOpen ? (
        <div className="flex flex-col gap-1" role="status">
          <p className="text-sm font-medium text-accent">Session open</p>
          {started && (
            <>
              <p className="text-sm">
                Code <span className="font-mono text-2xl font-semibold">{started.code}</span>
              </p>
              {!started.location_recorded && (
                <p className="text-sm opacity-70">
                  Location wasn&apos;t recorded, so there&apos;s no geofence for this session.
                </p>
              )}
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className={`mt-auto rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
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
    </li>
  );
}
