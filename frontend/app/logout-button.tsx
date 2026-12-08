"use client";

// Header "Log out" button. Clearing the token is enough: AuthGuard then sends
// the user to /login. Hidden while logged out.

import { clearToken, useHasToken } from "@/lib/api";

export function LogoutButton() {
  const hasToken = useHasToken();
  if (!hasToken) return null;

  return (
    <button
      type="button"
      onClick={clearToken}
      className="rounded-md px-3 py-1.5 text-sm hover:bg-black/5 dark:hover:bg-white/10"
    >
      Log out
    </button>
  );
}
