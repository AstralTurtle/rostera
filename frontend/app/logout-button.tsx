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
      className="btn btn-dark btn-sm"
    >
      Log out
    </button>
  );
}
