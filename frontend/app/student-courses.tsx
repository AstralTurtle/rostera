"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useHasToken } from "@/lib/api";
import { errorMessage, splitName, type FacultyClass } from "@/lib/faculty";
import { useLiveUpdates } from "@/lib/live";
import { StudentCheckIn } from "./student-check-in";

type StudentClass = Omit<FacultyClass, "role">;

// The home page lists enrollments. The course widget uses the same list to
// resolve the current session again before presenting the check-in form.
export function StudentCourses({ classId }: { classId?: number }) {
  const hasToken = useHasToken();
  const [classes, setClasses] = useState<StudentClass[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // Bumped to fetch again.
  const [fetches, setFetches] = useState(0);
  const refresh = useCallback(() => setFetches((n) => n + 1), []);
  const loaded = useRef(false);

  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    api<StudentClass[]>("/student/classes")
      .then((rows) => {
        if (stale) return;
        loaded.current = true;
        setClasses(rows);
      })
      .catch((e: unknown) => {
        // A failed refresh keeps the last list; only the first load shows the error.
        if (!stale && !loaded.current) setError(errorMessage(e));
      });
    return () => {
      stale = true;
    };
  }, [hasToken, attempt, fetches]);

  // The list is refetched when the server says a session started or closed in
  // one of your classes, so it shows up without a reload. On the course page
  // that stops once this class has an open session: the check-in form takes
  // over from there, and its result stays on screen after the session closes.
  const settled = classId !== undefined
    && classes?.find((c) => c.class_id === classId)?.open_session_id != null;
  useLiveUpdates(hasToken && !settled ? "/student/live" : null, refresh);

  if (!hasToken) return null;
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="field-error">Couldn&apos;t load your classes: {error}</p>
        <button type="button" className="btn btn-sm" onClick={() => {
          setError("");
          setAttempt((n) => n + 1);
        }}>Try again</button>
      </div>
    );
  }
  if (!classes) return <p role="status">Loading your classes…</p>;

  // Course page widget: the check-in form for this class's open session.
  if (classId !== undefined) {
    const course = classes.find((c) => c.class_id === classId);
    const open = course?.open_session_id != null;
    return (
      <section className="card flex min-h-64 flex-col">
        <div className={`card-bar h-12 ${open ? "bg-accent text-accent-foreground" : ""}`}>
          <h2>Attendance</h2>
          {open ? (
            <span className="flex items-center gap-2">
              <span aria-hidden className="live-dot" />
              Open
            </span>
          ) : (
            <span>Closed</span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-4 p-5">
          <h3 className="font-display text-2xl font-black">Check in</h3>
          {course?.open_session_id != null ? (
            <StudentCheckIn key={course.open_session_id} classId={classId} sessionId={course.open_session_id} />
          ) : <p>No open attendance session.</p>}
        </div>
      </section>
    );
  }

  // Home page: one card per class you take. Hidden when you take none (a
  // professor's home shows only what they teach).
  if (classes.length === 0) return null;
  return (
    <section className="flex flex-col">
      <div className="flex h-16 items-start">
        <h2 className="tag h-8">Your classes</h2>
      </div>
      {/* Same grid as the teaching cards: 4 cells tall, one-cell gutter. */}
      <ul className="grid gap-16 md:grid-cols-2 xl:grid-cols-3">
        {classes.map((course) => {
          const { code, title } = splitName(course.class_name);
          const open = course.open_session_id !== null;
          const href = `/classes/${course.class_id}`;
          return (
            <li key={course.class_id} className="card flex min-h-64 flex-col">
              <div className={`card-bar h-12 ${open ? "bg-accent text-accent-foreground" : ""}`}>
                <span>{code ?? "Course"}</span>
                <span>Section {course.section}</span>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-5">
                <h3 className="font-display text-2xl leading-tight font-black">
                  <Link href={href} className="hover:underline">{title}</Link>
                </h3>
                {open ? (
                  <div className="mt-auto flex flex-col gap-2">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span aria-hidden className="live-dot" />
                      Open now
                    </p>
                    <Link href={href} className="btn btn-primary">Check in</Link>
                  </div>
                ) : (
                  <p className="mt-auto text-sm">No session open.</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
