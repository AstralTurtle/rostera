"use client";

// Faculty home: one card per class the user teaches. The title opens the
// course page; the button starts (or reopens) the class's attendance session.
// GET /faculty/classes (backend/src/backend/routers/faculty.py).

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, useHasToken } from "@/lib/api";
import { SessionAction } from "./session-action";
import { errorMessage, splitName, type FacultyClass } from "@/lib/faculty";

export function TodaysCourses() {
  const [classes, setClasses] = useState<FacultyClass[] | null>(null);
  const [error, setError] = useState("");
  // The token is in localStorage, which the server render can't see: null
  // there (and while hydrating), then true/false.
  const hasToken = useHasToken();
  const [rejected, setRejected] = useState(false);
  const signedIn = hasToken === null ? null : hasToken && !rejected;
  // Bump to refetch on "Try again".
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
        />
      ))}
    </ul>
  );
}

function CourseCard({ course, featured }: { course: FacultyClass; featured: boolean }) {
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
        <h2 className="text-xl font-bold leading-tight">
          <Link href={`/classes/${course.class_id}`} className="hover:underline">
            {title}
          </Link>
        </h2>
        <p className="text-sm opacity-70">Section {course.section}</p>
      </div>
      <SessionAction course={course} featured={featured} />
    </li>
  );
}
