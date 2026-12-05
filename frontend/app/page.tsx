"use client";

// Placeholder home page: shows that the frontend can reach the backend.
// The real home page ("Teaching" + "Your classes") is built in #3 / #6.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Health = { status: string };

export default function Home() {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    api<Health>("/health")
      .then((body) => setState(body.status === "ok" ? "ok" : "error"))
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        setState("error");
      });
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-6 py-16">
      <h1 className="text-2xl font-semibold">Rostera</h1>
      <p role="status">
        {state === "loading" && "Checking the API…"}
        {state === "ok" && "API is up."}
        {state === "error" && `Can't reach the API: ${error}`}
      </p>
    </div>
  );
}
