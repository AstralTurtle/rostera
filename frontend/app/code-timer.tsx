"use client";

// A bar that drains as the attendance code runs out, with the time left.
// The remaining time is an estimate: it compares the server's expires_at with
// this browser's clock.

import { useSyncExternalStore } from "react";

/** Matches CODE_TTL in backend/src/backend/helpers/codes.py; only scales the bar. */
const CODE_LIFETIME_MS = 30_000;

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
    <div role="timer" className="flex flex-col gap-2 bg-foreground px-4 py-3 text-background">
      <div className="flex items-baseline justify-between font-mono">
        <span className="text-xs uppercase opacity-70">Expires in</span>
        <span className="text-2xl font-bold tabular-nums">0:{String(seconds).padStart(2, "0")}</span>
      </div>
      <div aria-hidden className="h-2 w-full bg-background/20">
        <div
          className="h-full bg-accent transition-[width] duration-1000 ease-linear"
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
    </div>
  );
}
