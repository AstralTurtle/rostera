"use client";

// The geofence reference for an open session (#7). Shows a "Record location"
// button when the session has no instructor location: the instructor started
// without one, or the backend restarted and lost it (it's kept in memory).
// GET / PUT /classes/{id}/sessions/{sid}/location
// (backend/src/backend/routers/locations.py).

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/faculty";
import { sessionPath } from "@/lib/sessions";
import { getPosition } from "@/app/session-action";

export function RecordLocation({
  classId,
  sessionId,
  initiallyRecorded,
  checkKey,
}: {
  classId: string;
  sessionId: string;
  /** From the start-session response (`?located=0`); null when unknown. */
  initiallyRecorded: boolean | null;
  /** Re-checks the server whenever this changes (each new code). */
  checkKey: unknown;
}) {
  const [recorded, setRecorded] = useState<boolean | null>(initiallyRecorded);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `${sessionPath(classId, sessionId)}/location`;

  useEffect(() => {
    let stale = false;
    api<{ recorded: boolean }>(path)
      .then((body) => {
        if (!stale) setRecorded(body.recorded);
      })
      .catch(() => {
        // Transient, or the session just closed (the page switches views).
        // Keep what we last knew.
      });
    return () => {
      stale = true;
    };
  }, [path, checkKey]);

  async function record() {
    setBusy(true);
    setError("");
    try {
      const position = await getPosition();
      if ("failure" in position) {
        setError(position.failure);
        return;
      }
      await api(path, { method: "PUT", body: JSON.stringify(position.coords) });
      setRecorded(true);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409 ? "This session is closed." : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }

  if (recorded !== false) return null;

  return (
    <div className="flex flex-col gap-2 border-t border-accent/30 pt-3">
      <p className="text-sm opacity-70">
        Location wasn&apos;t recorded, so there&apos;s no geofence for this session.
      </p>
      <button
        type="button"
        onClick={record}
        disabled={busy}
        className="rounded-md border border-black/25 px-4 py-2 text-sm font-semibold disabled:opacity-60 dark:border-white/30"
      >
        {busy ? "Recording…" : "Record location"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
