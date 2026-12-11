"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function AdminLoginForm() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(
          response.status === 401
            ? "Incorrect email or password."
            : result.detail ?? "Login failed. Please try again.",
        );
        return;
      }

      setPassword("");
      router.replace("/admin/licensing");
    } catch {
      setError("Can't reach the server. Try again in a moment.");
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
        Administrator email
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
        {submitting ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
