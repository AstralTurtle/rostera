"use client";

// A running attendance session: the temporary code students type in.
// GET /classes/{id}/sessions/{sid}/code and GET /faculty/classes. The code
// expires (expires_at), so the page asks for a new one when the timer runs out.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { api, ApiError, useHasToken } from "@/lib/api";
import { CodeTimer } from "@/app/code-timer";
import { errorMessage, splitName, type FacultyClass } from "@/lib/faculty";

// `expiresAt` is epoch ms. Each fetch makes a new object, so a refetch that
// returns the same code still restarts the expiry timer below.
type CodeState = { code: string; expiresAt: number };

export default function SessionPage({
  params,
}: {
  params: Promise<{ classId: string; sessionId: string }>;
}) {
  const { classId, sessionId } = use(params);
  const located = useSearchParams().get("located") !== "0";
  const hasToken = useHasToken();
  const [code, setCode] = useState<CodeState | null>(null);
  const [course, setCourse] = useState<FacultyClass | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  // Bumped when the code runs out, to fetch the next one.
  const [refreshes, setRefreshes] = useState(0);

  // Only these statuses mean the page can't work (signed out, no access,
  // gone, or session ended). Anything else is treated as transient.
  const fail = (e: unknown) => {
    const status = e instanceof ApiError ? e.status : 0;
    if ([401, 403, 404, 409].includes(status)) setError({ status, message: errorMessage(e) });
  };

  // The class name, for the title. Loaded once.
  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    api<FacultyClass[]>("/faculty/classes")
      .then((classes) => {
        if (!stale) setCourse(classes.find((c) => c.class_id === Number(classId)) ?? null);
      })
      .catch((e: unknown) => {
        if (!stale) fail(e);
      });
    return () => {
      stale = true;
    };
  }, [hasToken, classId]);

  // The code. The server issues a new one once the current one has expired.
  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    api<{ code: string; expires_at: string }>(`/classes/${classId}/sessions/${sessionId}/code`)
      .then((body) => {
        if (!stale) setCode({ code: body.code, expiresAt: Date.parse(body.expires_at) });
      })
      .catch((e: unknown) => {
        if (stale) return;
        fail(e);
        // Transient failure: keep showing the last code and try again in 1s.
        retry = setTimeout(() => setRefreshes((n) => n + 1), 1000);
      });
    return () => {
      stale = true;
      clearTimeout(retry);
    };
  }, [hasToken, classId, sessionId, refreshes]);

  // Ask for the next code when this one expires. If this browser's clock runs
  // ahead of the server's, the server may still hand back the same code; the
  // 1s floor keeps that to one request a second until it rotates.
  useEffect(() => {
    if (!code) return;
    const wait = Math.max(code.expiresAt - Date.now(), 1000);
    const id = setTimeout(() => setRefreshes((n) => n + 1), wait);
    return () => clearTimeout(id);
  }, [code]);

  const back = (
    <Link href={`/classes/${classId}`} className="text-sm text-accent">
      ← Course
    </Link>
  );

  if (hasToken === null) return <p className="px-6 py-10" role="status">Loading…</p>;
  if (!hasToken || error?.status === 401) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-10">
        {back}
        <p role="status">Sign in to see this session.</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-10">
        {back}
        <p role="alert">
          {error.status === 409
            ? "This session is closed."
            : error.status === 404 || error.status === 403
              ? "Session not found."
              : `Couldn't load this session: ${error.message}`}
        </p>
      </div>
    );
  }
  if (code === null) return <p className="px-6 py-10" role="status">Loading session…</p>;

  const name = course ? splitName(course.class_name) : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      {back}
      <div className="flex items-center gap-3">
        <h1 className="text-3xl font-bold">
          {name?.code ? `${name.code} · ` : ""}
          {name?.title ?? "Session"} · Session {sessionId}
        </h1>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">
          <span aria-hidden className="size-2 rounded-full bg-green-600" />
          Open
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <section className="flex flex-col gap-2 rounded-xl border border-accent bg-accent/5 p-5">
          <h2 className="text-sm opacity-70">Temporary code</h2>
          <p className="font-mono text-4xl font-bold tracking-wider text-accent">{code.code}</p>
          <CodeTimer expiresAt={code.expiresAt} />
          {!located && (
            <p className="text-sm opacity-70">
              Location wasn&apos;t recorded, so there&apos;s no geofence for this session.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-black/15 p-5 dark:border-white/20">
          <div className="flex justify-between border-b border-black/10 pb-2 text-sm opacity-70 dark:border-white/15">
            <span>Student</span>
            <span>Time</span>
          </div>
          <p className="pt-4 text-sm opacity-70">No check-ins yet.</p>
        </section>
      </div>
    </div>
  );
}
