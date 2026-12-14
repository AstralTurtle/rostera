"use client";

// The teaching half of the home page: one card per class the user teaches.
// Classes with an open session are grouped first under "In session". The title
// opens the course page; the button starts (or reopens) the attendance session.
// GET /faculty/classes (backend/src/backend/routers/faculty.py).

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, useHasToken } from "@/lib/api";
import { SessionAction } from "./session-action";
import { errorMessage, splitName, type FacultyClass } from "@/lib/faculty";

/** The classes you teach. */
export function Courses() {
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
        <button type="button" onClick={reload} className="btn btn-sm">
          Try again
        </button>
      </div>
    );
  }
  if (classes === null) return <p role="status">Loading your courses…</p>;
  // Students have none; their classes come from StudentCourses below.
  if (classes.length === 0) return null;

  const inSession = classes.filter((c) => c.open_session_id !== null);
  const rest = classes.filter((c) => c.open_session_id === null);

  return (
    <div className="flex flex-col gap-8">
      {inSession.length > 0 && <CourseSection heading="Teaching · In session" courses={inSession} live />}
      {rest.length > 0 && (
        <CourseSection heading={inSession.length > 0 ? "Teaching · Not in session" : "Teaching"} courses={rest} />
      )}
    </div>
  );
}

function CourseSection({
  heading,
  courses,
  live = false,
}: {
  heading: string;
  courses: FacultyClass[];
  live?: boolean;
}) {
  // Heading row is one cell tall; cards are 4 cells tall with a one-cell
  // gutter, so every card edge sits on the page grid.
  return (
    <section className="flex flex-col">
      <div className="flex h-16 items-start">
        <h2 className="tag h-8">
          {live && <span aria-hidden className="live-dot" />}
          {heading}
        </h2>
      </div>
      <ul className="grid gap-16 md:grid-cols-2 xl:grid-cols-3">
        {courses.map((c) => (
          <CourseCard key={c.class_id} course={c} featured={live} />
        ))}
      </ul>
    </section>
  );
}

function CourseCard({ course, featured }: { course: FacultyClass; featured: boolean }) {
  const { code, title } = splitName(course.class_name);

  return (
    <li className="card flex min-h-64 flex-col">
      <div className={`card-bar h-12 ${featured ? "bg-accent text-accent-foreground" : ""}`}>
        <span>{code ?? "Course"}</span>
        <span>Section {course.section}</span>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <h3 className="font-display text-2xl leading-tight font-black">
          <Link href={`/classes/${course.class_id}`} className="hover:underline">
            {title}
          </Link>
        </h3>
        <SessionAction course={course} featured={featured} />
      </div>
    </li>
  );
}
