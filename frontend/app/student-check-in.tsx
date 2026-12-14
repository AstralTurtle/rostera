"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/faculty";
import { CodeTimer } from "./code-timer";
import { getPosition } from "./session-action"

type CheckInResult = { attendance_status: string; flag_reason: string | null };

const flagReasonMessages: Partial<Record<string, string>> = {
  outside_geofence: "Your location was outside the attendance area.",
  student_location_unavailable: "Your device could not provide a location.",
  instructor_location_unavailable: "The instructor's location was unavailable.",
};

export function StudentCheckIn({ classId, sessionId }: { classId: number; sessionId: number }) {
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);

  useEffect(() => {
    if (outcome) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function refreshWindow() {
      let delay = 1000;

      try {
        const window = await api<{expires_at: string | null}>(
          `/classes/${classId}/sessions/${sessionId}/check-in`,
          {signal: controller.signal},
        );
        if (controller.signal.aborted) return;

        const deadline = window.expires_at ? Date.parse(window.expires_at) : null;
        setExpiresAt(deadline);
        if (deadline !== null) {
          delay = Math.max(deadline - Date.now(), 1000);
        }
      } catch (e: unknown) {
        if (controller.signal.aborted) return;

        if (e instanceof ApiError) {
          if (e.status === 401) return; // Auth guard should already be handling login.
          if (e.message === "session_closed" || e.message === "session_not_found" || e.status === 403) {
            setOutcome(e.message === "session_closed" 
              ? "This session has closed." 
              : "This session is unavailable.");
            return;
          }
        }

        // This because timing requests can fail while check-in works.
        setExpiresAt(null);
      }

      timer = setTimeout(refreshWindow, delay);
    }

    void refreshWindow();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [classId, sessionId, outcome]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !code.trim()) return;
    setPending(true);
    setError("");
    try {
      const position = await getPosition();
      const body = {
        code: code.trim(),
        ...("coords" in position ? { location: position.coords } : {})
      };
      const result = await api<CheckInResult>(`/classes/${classId}/sessions/${sessionId}/check-in`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setOutcome(result.attendance_status === "flagged"
        ? `You're checked in. Your attendance was flagged. ${flagReasonMessages[result.flag_reason ?? ""] ?? "The reason is unavailable."}`
        : "You're checked in.");
    } catch (e: unknown) {
      const detail = e instanceof ApiError ? e.message : "";
      switch (detail) {
        case "already_checked_in": setOutcome("You're already checked in."); break;
        case "session_closed": setOutcome("This session has closed."); break;
        case "session_not_found": setOutcome("This session is unavailable."); break;
        case "wrong_code": setError("Wrong code. Check the code shown by your instructor."); break;
        case "expired_code": setError("That code expired. Enter the current code."); break;
        default: setError(errorMessage(e));
      }
    } finally {
      setPending(false);
    }
  }

  if (outcome) return <p role="status" className="badge w-fit bg-mint px-4 py-2 text-sm whitespace-normal">{outcome}</p>;
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {expiresAt !== null && <CodeTimer expiresAt={expiresAt} />}
      <label htmlFor="attendance-code" className="text-sm font-semibold">Attendance code</label>
      <input id="attendance-code" value={code} onChange={(e) => setCode(e.target.value)}
        autoCapitalize="characters" autoComplete="off" spellCheck={false} required disabled={pending}
        placeholder="e.g. 9FD9J5"
        className="field font-mono text-lg tracking-[0.3em] uppercase" />
      {error && <p role="alert" className="field-error">{error}</p>}
      <button type="submit" disabled={pending || !code.trim()} className="btn btn-primary">
        {pending ? "Checking in…" : "Check in"}
      </button>
    </form>
  );
}
