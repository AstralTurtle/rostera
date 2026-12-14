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

// The published Tableau dashboard (#11). A build arg, like the branding
// settings; when it's empty the Analytics widget doesn't appear at all.
const ANALYTICS_URL = process.env.NEXT_PUBLIC_ANALYTICS_URL || "";

/**
 * A link to the attendance analytics dashboard, only when a dashboard URL is
 * set. It's a paid add-on, so GET /analytics/status says whether the
 * institution's license includes it.
 */
function AnalyticsWidget() {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    if (!ANALYTICS_URL) return;
    let stale = false;
    api<{ enabled: boolean }>("/analytics/status")
      .then((s) => {
        if (!stale) setEnabled(s.enabled);
      })
      .catch(() => {
        // Not worth an error box on the course page; just leave it out.
        if (!stale) setEnabled(false);
      });
    return () => {
      stale = true;
    };
  }, []);

  if (!ANALYTICS_URL || enabled === null) return null;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-black/15 p-5 dark:border-white/20">
      <h2 className="text-xl font-bold">Analytics</h2>
      {enabled ? (
        <>
          <p className="text-sm opacity-70">
            Attendance rates by class, session and student, from closed sessions.
          </p>
          <a
            href={ANALYTICS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto rounded-md bg-accent px-4 py-2 text-center text-sm font-semibold text-accent-foreground"
          >
            Open dashboard ↗
          </a>
        </>
      ) : (
        <p className="text-sm opacity-70">
          The analytics dashboard is an add-on that your institution&apos;s plan doesn&apos;t
          include yet.
        </p>
      )}
    </section>
  );
}

// Students have no widgets yet (check-in is #6).
export const WIDGETS: Record<Role, Widget[]> = {
  instructor: [AttendanceSessionWidget, AnalyticsWidget],
  ta: [AttendanceSessionWidget, AnalyticsWidget],
  student: [StudentCourses],
};
