// The live attendance view for one session (#5): types, live updates, and the CSV
// download. Routes are in backend/src/backend/routers/sessions.py. Client
// components only.

import { useCallback, useEffect, useState } from "react";
import { api, API_URL, ApiError, getToken } from "@/lib/api";
import { useLiveUpdates } from "@/lib/live";

export type AttendanceStatus = "present" | "flagged" | "absent" | "not_yet";

/** One student row. `not_yet` is never saved: no record, and the session is still open. */
export type StudentAttendance = {
  user_id: number;
  full_name: string;
  email: string;
  status: AttendanceStatus;
  verified_at: string | null;
  flag_reason: string | null;
};

/** GET /classes/{id}/sessions/{sid}, and the body of POST .../close. */
export type SessionView = {
  session_id: number;
  class_id: number;
  status: "open" | "closed";
  started_at: string;
  closed_at: string | null;
  checked_in: number; // present + flagged
  total: number;
  students: StudentAttendance[];
};

/** Statuses that mean the page can't work. Anything else keeps the last view. */
export const FATAL_STATUSES = [401, 403, 404];

export const sessionPath = (classId: string | number, sessionId: string | number) =>
  `/classes/${classId}/sessions/${sessionId}`;

/**
 * The session, refetched whenever the server says it changed (a check-in, or
 * it was closed) while it's open. The socket is dropped once it's closed. A
 * failed fetch keeps the last view; only FATAL_STATUSES are returned as `error`.
 */
export function useSessionView(classId: string, sessionId: string, enabled: boolean) {
  const [view, setView] = useState<SessionView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  // Bumped to fetch again.
  const [fetches, setFetches] = useState(0);
  const refresh = useCallback(() => setFetches((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let stale = false;
    api<SessionView>(sessionPath(classId, sessionId))
      .then((v) => {
        if (!stale) setView(v);
      })
      .catch((e: unknown) => {
        if (!stale && e instanceof ApiError && FATAL_STATUSES.includes(e.status)) setError(e);
      });
    return () => {
      stale = true;
    };
  }, [enabled, classId, sessionId, fetches]);

  useLiveUpdates(
    enabled && view?.status === "open" ? `${sessionPath(classId, sessionId)}/live` : null,
    refresh,
  );

  return { view, setView, error, refresh };
}

/** Close the session. Students who haven't checked in are saved as absent. */
export function closeSession(classId: string, sessionId: string): Promise<SessionView> {
  return api<SessionView>(`${sessionPath(classId, sessionId)}/close`, { method: "POST" });
}

/**
 * Download a closed session's results as CSV. Goes through fetch (not a plain
 * link) because the API needs the login token in a header.
 */
export async function downloadCsv(classId: string, sessionId: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_URL}${sessionPath(classId, sessionId)}/export.csv`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      // The body wasn't JSON.
    }
    throw new ApiError(res.status, message);
  }

  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `attendance-session-${sessionId}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before freeing the file.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
