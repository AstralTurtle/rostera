"use client";

// POST /auth/login (backend/src/backend/routers/auth.py). It's an OAuth2
// password form, so the email goes in the `username` field. On success the
// token is stored and AuthGuard moves the user on to `next` or the home page.

import { useState, type FormEvent } from "react";
import { ApiError, api, setToken } from "@/lib/api";

type Token = { access_token: string; token_type: string };

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const body = new URLSearchParams({ username: email, password });
      const { access_token } = await api<Token>("/auth/login", { method: "POST", body });
      // Next keeps this page mounted (hidden) after AuthGuard navigates away,
      // so reset the form for the next time it shows, e.g. after logging out.
      setPassword("");
      setToken(access_token);
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setError("Can't reach the server. Try again in a moment.");
      } else if (err.status === 401) {
        setError("Incorrect email or password.");
      } else {
        setError(`Login failed: ${err.message}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const label = "flex flex-col gap-2 text-sm font-semibold";
  const input =
    "h-13 rounded-xl border-[1.5px] border-black/15 bg-transparent px-4 text-base font-normal outline-none focus:border-accent focus:ring-3 focus:ring-accent/25 dark:border-white/25";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <label className={label}>
        Email
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={input}
        />
      </label>
      <label className={label}>
        Password
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={input}
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="mt-2 h-14 rounded-[14px] bg-accent px-4 text-[17px] font-semibold text-accent-foreground hover:opacity-90 focus-visible:ring-3 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60"
      >
        {submitting ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}
