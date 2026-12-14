"use client";

// A course page. What's on it depends on the user's role in this class, which
// comes from GET /auth/me (roles are per class, so the same person can teach
// one course and take another).

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { api, ApiError, useHasToken } from "@/lib/api";
import { errorMessage, splitName, type Me } from "@/lib/faculty";
import { WIDGETS } from "./widgets";

export default function CoursePage({ params }: { params: Promise<{ classId: string }> }) {
  const classId = Number(use(params).classId);
  const hasToken = useHasToken();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);

  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    api<Me>("/auth/me")
      .then((m) => {
        if (!stale) setMe(m);
      })
      .catch((e: unknown) => {
        if (!stale) setError({ status: e instanceof ApiError ? e.status : 0, message: errorMessage(e) });
      });
    return () => {
      stale = true;
    };
  }, [hasToken]);

  const shell = (children: React.ReactNode) => (
    <div className="shell flex flex-col gap-16 pb-32">
      <div className="flex h-16 items-center">
        <Link href="/courses" className="btn btn-sm">
          ← Today&apos;s courses
        </Link>
      </div>
      {children}
    </div>
  );

  if (hasToken === null) return <p className="shell py-16" role="status">Loading…</p>;
  if (!hasToken || error?.status === 401) return shell(<p role="status">Sign in to see this course.</p>);
  if (error) return shell(<p role="alert">Couldn&apos;t load this course: {error.message}</p>);
  if (me === null) return <p className="shell py-16" role="status">Loading course…</p>;

  const course = me.enrollments.find((e) => e.class_id === classId);
  if (!course) return shell(<p role="alert">Course not found.</p>);

  const { code, title } = splitName(course.class_name);
  const widgets = WIDGETS[course.role];

  return shell(
    <>
      {/* Two cells tall, so the widgets below start on a grid line. */}
      <div className="flex min-h-32 flex-col justify-end gap-4">
        <p className="tag h-8">
          {code ?? "Course"} · Section {course.section}
        </p>
        <h1 className="display text-4xl sm:text-5xl">{title}</h1>
      </div>
      {widgets.length > 0 && (
        <div className="grid gap-16 md:grid-cols-2">
          {widgets.map((Widget, i) => (
            <Widget key={i} classId={classId} />
          ))}
        </div>
      )}
    </>,
  );
}
