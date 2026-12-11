// Shared helper for calling the FastAPI backend from client components.
//
// The login token lives in localStorage and is sent as a Bearer header (see
// backend/src/backend/auth.py). The server can't read localStorage, so call
// these from client components ("use client") only.

import { useSyncExternalStore } from "react";

// Inlined at build time (Dockerfile build arg), so a change needs a rebuild.
export const API_URL =process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const TOKEN_KEY = "rostera.token";

// Components that re-render when the token changes (see useHasToken).
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab logging in or out changes localStorage too.
  const onStorage = (e: StorageEvent) => {
    if (e.key === TOKEN_KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  notify();
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  notify();
}

/**
 * Whether a login token is stored, kept up to date by setToken / clearToken.
 * The server render can't see localStorage, so this is null there (and while
 * hydrating), then true or false.
 */
export function useHasToken(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => getToken() !== null,
    () => null,
  );
}

/** A non-2xx response. `message` is FastAPI's `detail` when it's a string. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Fetch `path` from the API and return the parsed JSON body.
 *
 * Adds the Bearer token when logged in. A string body is sent as JSON; pass a
 * URLSearchParams body for form posts such as POST /auth/login.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });

  if (!res.ok) {
    // The token expired (60 minutes) or is invalid. Dropping it sends the user
    // back to /login through AuthGuard.
    if (res.status === 401 && token) clearToken();

    let message = res.statusText;
    try {
      const body = await res.json();
      // Validation errors (422) have a list here; keep statusText for those.
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      // The body wasn't JSON.
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
