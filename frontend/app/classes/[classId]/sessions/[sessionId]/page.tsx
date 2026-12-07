"use client";

// An attendance session (#3, #5).
// - Open: the temporary code students type in, its countdown, a live list of
//   who has checked in (updated live over a WebSocket), and Close session.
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
    <div className="flex h-16 items-center">
      <Link href={`/classes/${classId}`} className="btn btn-sm">
        ← Course
      </Link>
    </div>
  );
  const error = session.error ?? pageError;

  if (hasToken === null) return <p className="shell py-16" role="status">Loading…</p>;
  if (!hasToken || error?.status === 401) {
    return (
      <div className="shell flex flex-col gap-4 pb-16">
        {back}
        <p role="status">Sign in to see this session.</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="shell flex flex-col gap-4 pb-16">
        {back}
        <p role="alert" className="field-error">
          {error.status === 404 || error.status === 403
            ? "Session not found."
            : `Couldn't load this session: ${error.message}`}
        </p>
      </div>
    );
  }
  if (view === null) return <p className="shell py-16" role="status">Loading session…</p>;

  const name = course ? splitName(course.class_name) : null;

  return (
    <div className="shell flex flex-col gap-16 pb-32">
      {back}
      {/* Two cells tall, so the panels below start on a grid line. */}
      <div className="flex min-h-32 flex-wrap items-end gap-x-6 gap-y-4">
        <div className="flex flex-col gap-4">
          <p className={`tag h-8 ${isOpen ? "bg-accent text-accent-foreground" : ""}`}>
            {isOpen && <span aria-hidden className="live-dot" />}
            Session {sessionId} · {isOpen ? "Open" : "Closed"}
          </p>
          <h1 className="display text-4xl sm:text-5xl">
            {name?.code ? `${name.code} · ` : ""}
            {name?.title ?? "Session"}
          </h1>
        </div>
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

      {/* Left panel 5 cells (6 on wide screens), one-cell gutter, list fills the rest. */}
      <div className="grid gap-16 lg:grid-cols-[320px_1fr] xl:grid-cols-[384px_1fr]">
        {isOpen ? (
          <section className="card flex flex-col self-start">
            <div className="card-bar h-12">
              <h2>Temporary code</h2>
              <span className="flex items-center gap-2">
                <span aria-hidden className="live-dot" />
                Live
              </span>
            </div>
            <div className="flex flex-col gap-5 p-5">
              {code ? (
                <>
                  <p className="sr-only">{code.code}</p>
                  <div aria-hidden className="grid grid-cols-6 gap-1.5">
                    {code.code.split("").map((ch, i) => (
                      <span
                        key={i}
                        className="flex aspect-[3/4] items-center justify-center border-2 border-foreground bg-accent font-display text-3xl font-black text-accent-foreground"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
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
            </div>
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
    <section className="card flex flex-col self-start">
      <div className="card-bar h-12">
        <h2>Results</h2>
        {view.closed_at && <span>Closed {formatTime(view.closed_at)}</span>}
      </div>
      <div className="flex flex-col gap-5 p-5">
        <dl className="grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Present", count("present"), "bg-mint"],
              ["Flagged", count("flagged"), "bg-yellow"],
              ["Absent", count("absent"), "bg-pink"],
            ] as const
          ).map(([label, n, fill]) => (
            <div key={label} className={`border-2 border-foreground p-2 ${fill}`}>
              <dt className="font-mono text-xs uppercase">{label}</dt>
              <dd className="font-display text-3xl font-black tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={download} disabled={busy} className="btn btn-primary">
          {busy ? "Downloading…" : "Download CSV"}
        </button>
        {error && (
          <p role="alert" className="field-error">
            Couldn&apos;t download the CSV: {error}
          </p>
        )}
      </div>
    </section>
  );
}
