"use client";

// A ring that drains as the attendance code runs out, with the seconds left.
// The remaining time is an estimate: it compares the server's expires_at with
// this browser's clock.

import { useSyncExternalStore } from "react";

/** Matches CODE_TTL in backend/src/backend/helpers/codes.py; only scales the ring. */
const CODE_LIFETIME_MS = 30_000;

const RADIUS = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function subscribeToSeconds(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}

/** The current time, ticking once a second. 0 on the server render. */
function useNow(): number {
  return useSyncExternalStore(
    subscribeToSeconds,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => 0,
  );
}

export function CodeTimer({ expiresAt }: { expiresAt: number }) {
  const now = useNow();
  const remainingMs = now === 0 ? CODE_LIFETIME_MS : Math.max(0, expiresAt - now);
  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = Math.min(1, remainingMs / CODE_LIFETIME_MS);

  return (
    <div role="timer" className="flex items-center gap-3">
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r={RADIUS} fill="none" strokeWidth="6" className="stroke-black/10 dark:stroke-white/15" />
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-accent transition-[stroke-dashoffset] duration-1000 ease-linear"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          transform="rotate(-90 32 32)"
        />
        <text x="32" y="37" textAnchor="middle" className="fill-current text-base font-semibold">
          {seconds}
        </text>
      </svg>
      <p className="text-sm opacity-70">
        Expires in
        <br />0:{String(seconds).padStart(2, "0")}
      </p>
    </div>
  );
}
