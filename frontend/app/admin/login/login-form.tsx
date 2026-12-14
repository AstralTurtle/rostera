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
  const input = "field";

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-5">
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
        <p role="alert" className="field-error">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn btn-dark btn-lg mt-auto"
      >
        {submitting ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
