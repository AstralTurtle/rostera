"use client";

// The widgets on a course page, chosen by the user's role in that class.
// Add a widget by writing a component and listing it under the roles that
// should see it.

import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { errorMessage, type FacultyClass, type Role } from "@/lib/faculty";
import { SessionAction } from "@/app/session-action";
import { StudentCourses } from "@/app/student-courses";

type Widget = ComponentType<{ classId: number }>;

/** Start or reopen the class's attendance session. */
function AttendanceSessionWidget({ classId }: { classId: number }) {
  const [course, setCourse] = useState<FacultyClass | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    api<FacultyClass[]>("/faculty/classes")
      .then((list) => {
        if (!stale) setCourse(list.find((c) => c.class_id === classId) ?? null);
      })
      .catch((e: unknown) => {
        if (!stale) setError(errorMessage(e));
      });
    return () => {
      stale = true;
    };
  }, [classId]);

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-accent bg-accent/5 p-5">
      <h2 className="text-xl font-bold">Attendance</h2>
      {error ? (
        <p role="alert">Couldn&apos;t load attendance: {error}</p>
      ) : course ? (
        <SessionAction course={course} />
      ) : (
        <p role="status">Loading…</p>
      )}
    </section>
  );
}

export const WIDGETS: Record<Role, Widget[]> = {
  instructor: [AttendanceSessionWidget],
  ta: [AttendanceSessionWidget],
  student: [StudentCourses],
};
