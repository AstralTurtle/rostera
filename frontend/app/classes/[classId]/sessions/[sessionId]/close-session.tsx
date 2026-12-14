"use client";

// "Close session", with a confirm step: closing marks everyone who hasn't
// checked in as absent and can't be undone. POST .../close.

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/faculty";
import { closeSession, type SessionView } from "@/lib/sessions";

export function CloseSession({
  classId,
  sessionId,
  view,
  onClosed,
  onAlreadyClosed,
}: {
  classId: string;
  sessionId: string;
  view: SessionView;
  onClosed: (view: SessionView) => void;
  /** Someone else closed it first (409): reload the view. */
  onAlreadyClosed: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const notYet = view.students.filter((s) => s.status === "not_yet").length;

  async function close() {
    setBusy(true);
    setError("");
    try {
      onClosed(await closeSession(classId, sessionId));
      setConfirming(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setConfirming(false);
        onAlreadyClosed();
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-md border border-red-600 px-4 py-2 text-sm font-semibold text-red-700 dark:border-red-400 dark:text-red-300"
      >
        Close session
      </button>
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="close-session-title"
            aria-describedby="close-session-body"
            className="w-full max-w-sm rounded-xl bg-background p-5 shadow-xl"
          >
            <h2 id="close-session-title" className="text-lg font-semibold">
              Close this session?
            </h2>
            <p id="close-session-body" className="mt-2 text-sm opacity-80">
              {notYet === 0
                ? "Every student has checked in."
                : `${notYet} ${notYet === 1 ? "student who hasn't" : "students who haven't"} checked in will be marked absent.`}{" "}
              Students can&apos;t check in after this, and it can&apos;t be undone.
            </p>
            {error && (
              <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? "Closing…" : "Close session"}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="rounded-md border border-black/25 px-4 py-2 text-sm font-semibold dark:border-white/30"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
