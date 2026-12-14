"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useHasToken } from "@/lib/api";
import { errorMessage, splitName, type FacultyClass } from "@/lib/faculty";
import { StudentCheckIn } from "./student-check-in";

type StudentClass = Omit<FacultyClass, "role">;

// The home page lists enrollments. The course widget uses the same list to
// resolve the current session again before presenting the check-in form.
export function StudentCourses({ classId }: { classId?: number }) {
  const hasToken = useHasToken();
  const [classes, setClasses] = useState<StudentClass[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    api<StudentClass[]>("/student/classes")
      .then((rows) => { if (!stale) setClasses(rows); })
      .catch((e: unknown) => { if (!stale) setError(errorMessage(e)); });
    return () => { stale = true; };
  }, [hasToken, attempt]);

  if (!hasToken) return null;
  if (error) {
    return (
      <div role="alert">
        <p>Couldn&apos;t load your classes: {error}</p>
        <button type="button" className="text-accent underline" onClick={() => {
          setError("");
          setAttempt((n) => n + 1);
        }}>Try again</button>
      </div>
    );
  }
  if (!classes) return <p role="status">Loading your classes…</p>;

  if (classId !== undefined) {
    const course = classes.find((c) => c.class_id === classId);
    return (
      <section className="flex flex-col gap-4 rounded-xl border p-5">
        <h2 className="text-xl font-bold">Attendance</h2>
        {course?.open_session_id != null ? (
          <StudentCheckIn key={course.open_session_id} classId={classId} sessionId={course.open_session_id} />
        ) : <p>No open attendance session.</p>}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">Your classes</h2>
      {classes.length === 0 && <p>You aren&apos;t enrolled as a student in any classes.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {classes.map((course) => {
          const { code, title } = splitName(course.class_name);
          const open = course.open_session_id !== null;
          const href = `/classes/${course.class_id}`;
          return (
            <li key={course.class_id} className={`flex flex-col gap-2 rounded-xl border p-5 ${open ? "border-accent bg-accent/5" : "border-black/15 dark:border-white/20"}`}>
              {code && <p className="text-sm font-semibold text-accent">{code}</p>}
              <h3 className="text-xl font-bold"><Link href={href} className="hover:underline">{title}</Link></h3>
              <p className="text-sm opacity-70">Section {course.section}</p>
              {open && <>
                <p className="font-semibold">Open now</p>
                <Link href={href} className="self-start text-accent underline">Check in</Link>
              </>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
