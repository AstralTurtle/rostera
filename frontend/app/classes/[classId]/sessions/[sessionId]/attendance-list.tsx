"use client";

// The session's student list: "Checked in N / M", then one row per student
// with a status badge and check-in time. Flagged rows show why (#7).

import type { AttendanceStatus, SessionView } from "@/lib/sessions";

const BADGES: Record<AttendanceStatus, { label: string; className: string }> = {
  present: {
    label: "Present",
    className: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  },
  flagged: {
    label: "Flagged",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  },
  not_yet: {
    label: "Not yet",
    className: "bg-black/5 text-black/60 dark:bg-white/10 dark:text-white/60",
  },
  absent: {
    label: "Absent",
    className: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  },
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const { label, className } = BADGES[status];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>{label}</span>
  );
}

/** "2:05:09 PM" in the viewer's time zone. */
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });

export function AttendanceList({ view }: { view: SessionView }) {
  return (
    <section className="flex flex-col rounded-xl border border-black/15 p-5 dark:border-white/20">
      <p className="pb-3 text-lg font-semibold" aria-live="polite">
        Checked in {view.checked_in} / {view.total}
      </p>
      <div className="flex justify-between border-b border-black/10 pb-2 text-sm opacity-70 dark:border-white/15">
        <span>Student</span>
        <span>Time</span>
      </div>
      {view.students.length === 0 ? (
        <p className="pt-4 text-sm opacity-70">No students are enrolled in this class.</p>
      ) : (
        <ul className="divide-y divide-black/10 dark:divide-white/15">
          {view.students.map((s) => (
            <li key={s.user_id} className="flex items-start justify-between gap-4 py-3">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{s.full_name}</span>
                  <StatusBadge status={s.status} />
                </div>
                <span className="truncate text-xs opacity-60">{s.email}</span>
                {s.flag_reason && (
                  <span className="text-sm text-amber-800 dark:text-amber-300">{s.flag_reason}</span>
                )}
              </div>
              <span className="shrink-0 text-sm tabular-nums opacity-80">
                {s.verified_at ? formatTime(s.verified_at) : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
