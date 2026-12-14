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
        className="btn btn-danger"
      >
        Close session
      </button>
      {confirming && (
        <div className="overlay">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="close-session-title"
            aria-describedby="close-session-body"
            className="dialog"
          >
            <h2 id="close-session-title" className="display text-2xl">
              Close this session?
            </h2>
            <p id="close-session-body" className="mt-3 text-sm">
              {notYet === 0
                ? "Every student has checked in."
                : `${notYet} ${notYet === 1 ? "student who hasn't" : "students who haven't"} checked in will be marked absent.`}{" "}
              Students can&apos;t check in after this, and it can&apos;t be undone.
            </p>
            {error && (
              <p role="alert" className="field-error mt-3">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="btn btn-danger"
              >
                {busy ? "Closing…" : "Close session"}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="btn"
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
