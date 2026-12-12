"use client";

// An attendance session (#3, #5).
// - Open: the temporary code students type in, its countdown, a live list of
//   who has checked in (polled every few seconds), and Close session.
// - Closed: the totals and a CSV download.
// GET /classes/{id}/sessions/{sid}, GET .../code (only while open), and
// GET /faculty/classes for the title.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { api, ApiError, useHasToken } from "@/lib/api";
import { CodeTimer } from "@/app/code-timer";
import { errorMessage, splitName, type FacultyClass } from "@/lib/faculty";
import { downloadCsv, FATAL_STATUSES, sessionPath, useSessionView, type SessionView } from "@/lib/sessions";
import { AttendanceList, formatTime } from "./attendance-list";
import { CloseSession } from "./close-session";
import { RecordLocation } from "./record-location";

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
  const session = useSessionView(classId, sessionId, hasToken === true);
  const view = session.view;
  const isOpen = view?.status === "open";
  const [code, setCode] = useState<CodeState | null>(null);
  const [course, setCourse] = useState<FacultyClass | null>(null);
  const [pageError, setPageError] = useState<{ status: number; message: string } | null>(null);
  // Bumped when the code runs out, to fetch the next one.
  const [refreshes, setRefreshes] = useState(0);

  // Only these statuses mean the page can't work (signed out, no access, or
  // gone). Anything else is treated as transient.
  const fail = (e: unknown) => {
    const status = e instanceof ApiError ? e.status : 0;
    if (FATAL_STATUSES.includes(status)) setPageError({ status, message: errorMessage(e) });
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

  // The code, only while the session is open. The server issues a new one
  // once the current one has expired.
  const refreshSession = session.refresh;
  useEffect(() => {
    if (!hasToken || !isOpen) return;
    let stale = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    api<{ code: string; expires_at: string }>(`${sessionPath(classId, sessionId)}/code`)
      .then((body) => {
        if (!stale) setCode({ code: body.code, expiresAt: Date.parse(body.expires_at) });
      })
      .catch((e: unknown) => {
        if (stale) return;
        // 409: it was closed (maybe in another tab). Reload the session to
        // switch to the closed view.
        if (e instanceof ApiError && e.status === 409) return refreshSession();
        fail(e);
        // Transient failure: keep showing the last code and try again in 1s.
        retry = setTimeout(() => setRefreshes((n) => n + 1), 1000);
      });
    return () => {
      stale = true;
      clearTimeout(retry);
    };
  }, [hasToken, isOpen, classId, sessionId, refreshes, refreshSession]);

  // Ask for the next code when this one expires. If this browser's clock runs
  // ahead of the server's, the server may still hand back the same code; the
  // 1s floor keeps that to one request a second until it rotates.
  useEffect(() => {
    if (!code || !isOpen) return;
    const wait = Math.max(code.expiresAt - Date.now(), 1000);
    const id = setTimeout(() => setRefreshes((n) => n + 1), wait);
    return () => clearTimeout(id);
  }, [code, isOpen]);

  const back = (
    <Link href={`/classes/${classId}`} className="text-sm text-accent">
      ← Course
    </Link>
  );
  const error = session.error ?? pageError;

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
          {error.status === 404 || error.status === 403
            ? "Session not found."
            : `Couldn't load this session: ${error.message}`}
        </p>
      </div>
    );
  }
  if (view === null) return <p className="px-6 py-10" role="status">Loading session…</p>;

  const name = course ? splitName(course.class_name) : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      {back}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">
          {name?.code ? `${name.code} · ` : ""}
          {name?.title ?? "Session"} · Session {sessionId}
        </h1>
        {isOpen ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">
            <span aria-hidden className="size-2 rounded-full bg-green-600" />
            Open
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/10 px-3 py-1 text-sm font-semibold dark:bg-white/15">
            Closed
          </span>
        )}
        {isOpen && (
          <div className="ml-auto">
            <CloseSession
              classId={classId}
              sessionId={sessionId}
              view={view}
              onClosed={session.setView}
              onAlreadyClosed={session.refresh}
            />
          </div>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        {isOpen ? (
          <section className="flex flex-col gap-2 self-start rounded-xl border border-accent bg-accent/5 p-5">
            <h2 className="text-sm opacity-70">Temporary code</h2>
            {code ? (
              <>
                <p className="font-mono text-4xl font-bold tracking-wider text-accent">{code.code}</p>
                <CodeTimer expiresAt={code.expiresAt} />
              </>
            ) : (
              <p role="status">Loading code…</p>
            )}
            <RecordLocation
              classId={classId}
              sessionId={sessionId}
              initiallyRecorded={located ? null : false}
              checkKey={code?.expiresAt}
            />
          </section>
        ) : (
          <Results classId={classId} sessionId={sessionId} view={view} />
        )}

        <AttendanceList view={view} />
      </div>
    </div>
  );
}

/** A closed session's totals and the CSV download. */
function Results({ classId, sessionId, view }: { classId: string; sessionId: string; view: SessionView }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = (status: string) => view.students.filter((s) => s.status === status).length;

  async function download() {
    setBusy(true);
    setError("");
    try {
      await downloadCsv(classId, sessionId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 self-start rounded-xl border border-black/15 p-5 dark:border-white/20">
      <h2 className="text-lg font-semibold">Results</h2>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Present", count("present")],
          ["Flagged", count("flagged")],
          ["Absent", count("absent")],
        ].map(([label, n]) => (
          <div key={label} className="rounded-lg bg-black/[0.03] p-2 dark:bg-white/5">
            <dt className="text-xs opacity-70">{label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      {view.closed_at && <p className="text-sm opacity-70">Closed at {formatTime(view.closed_at)}</p>}
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground disabled:opacity-60"
      >
        {busy ? "Downloading…" : "Download CSV"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          Couldn&apos;t download the CSV: {error}
        </p>
      )}
    </section>
  );
}
