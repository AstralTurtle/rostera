"use client";

// The session's student list: "Checked in N / M", then one row per student
// with a status badge and check-in time. Flagged rows show why (#7).

import type { AttendanceStatus, SessionView } from "@/lib/sessions";

const BADGES: Record<AttendanceStatus, { label: string; className: string }> = {
  present: { label: "Present", className: "bg-mint" },
  flagged: { label: "Flagged", className: "bg-yellow" },
  not_yet: { label: "Not yet", className: "bg-background border-dashed" },
  absent: { label: "Absent", className: "bg-pink" },
};

// The flag_reason codes saved by the geofence check (backend/helpers/geofence.py).
// An unknown code is shown as is.
const FLAG_REASONS: Partial<Record<string, string>> = {
  outside_geofence: "Too far from the classroom",
  student_location_unavailable: "No location from the student's device",
  instructor_location_unavailable: "No instructor location recorded",
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const { label, className } = BADGES[status];
  return <span className={`badge ${className}`}>{label}</span>;
}

/** "2:05:09 PM" in the viewer's time zone. */
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });

export function AttendanceList({ view }: { view: SessionView }) {
  return (
    <section className="card flex flex-col">
      <div className="card-bar h-12">
        <h2>Roster</h2>
        <span aria-live="polite">
          Checked in{" "}
          <strong className="font-bold">
            {view.checked_in} / {view.total}
          </strong>
        </span>
      </div>
      {view.total > 0 && (
        <div aria-hidden className="flex flex-wrap gap-1.5 border-b-2 border-foreground px-5 py-4">
          {view.students.map((s) => (
            <span
              key={s.user_id}
              className={`size-4 border border-foreground ${BADGES[s.status].className}`}
            />
          ))}
        </div>
      )}
      <div className="flex justify-between border-b border-foreground px-5 py-2 font-mono text-xs uppercase">
        <span>Student</span>
        <span>Time</span>
      </div>
      {view.students.length === 0 ? (
        <p className="px-5 py-4 text-sm">No students are enrolled in this class.</p>
      ) : (
        <ul className="divide-y divide-foreground/20">
          {view.students.map((s) => (
            <li key={s.user_id} className="flex items-start justify-between gap-4 px-5 py-3">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{s.full_name}</span>
                  <StatusBadge status={s.status} />
                </div>
                <span className="truncate text-xs opacity-60">{s.email}</span>
                {s.flag_reason && (
                  <span className="w-fit bg-yellow px-1.5 text-sm">
                    {FLAG_REASONS[s.flag_reason] ?? s.flag_reason}
                  </span>
                )}
              </div>
              <span className="shrink-0 font-mono text-sm tabular-nums">
                {s.verified_at ? formatTime(s.verified_at) : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
