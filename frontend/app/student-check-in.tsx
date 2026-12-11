"use client";

import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/faculty";

type CheckInResult = { attendance_status: string; flag_reason: string | null };

export function StudentCheckIn({ classId, sessionId }: { classId: number; sessionId: number }) {
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !code.trim()) return;
    setPending(true);
    setError("");
    try {
      const result = await api<CheckInResult>(`/classes/${classId}/sessions/${sessionId}/check-in`, {
        method: "POST",
        body: JSON.stringify({ code: code.trim() }),
      });
      setOutcome(result.attendance_status === "flagged"
        ? `You're checked in. Your attendance was flagged: ${result.flag_reason ?? "Reason unavailable."}`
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

  if (outcome) return <p role="status">{outcome}</p>;
  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-3">
      <label htmlFor="attendance-code" className="font-semibold">Attendance code</label>
      <input id="attendance-code" value={code} onChange={(e) => setCode(e.target.value)}
        autoCapitalize="characters" autoComplete="off" spellCheck={false} required disabled={pending}
        className="w-full rounded border px-3 py-2 font-mono" />
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={pending || !code.trim()}
        className="rounded bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50">
        {pending ? "Checking in…" : "Check in"}
      </button>
    </form>
  );
}
