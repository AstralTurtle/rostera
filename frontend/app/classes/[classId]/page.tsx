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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <Link href="/" className="text-sm text-accent">
        ← Today&apos;s courses
      </Link>
      {children}
    </div>
  );

  if (hasToken === null) return <p className="px-6 py-10" role="status">Loading…</p>;
  if (!hasToken || error?.status === 401) return shell(<p role="status">Sign in to see this course.</p>);
  if (error) return shell(<p role="alert">Couldn&apos;t load this course: {error.message}</p>);
  if (me === null) return <p className="px-6 py-10" role="status">Loading course…</p>;

  const course = me.enrollments.find((e) => e.class_id === classId);
  if (!course) return shell(<p role="alert">Course not found.</p>);

  const { code, title } = splitName(course.class_name);
  const widgets = WIDGETS[course.role];

  return shell(
    <>
      <div className="flex flex-col gap-1">
        {code && <p className="font-semibold text-accent">{code}</p>}
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="opacity-70">Section {course.section}</p>
      </div>
      {widgets.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2">
          {widgets.map((Widget, i) => (
            <Widget key={i} classId={classId} />
          ))}
        </div>
      )}
    </>,
  );
}
