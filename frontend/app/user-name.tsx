"use client";

// Signed-in user's name for the header (GET /auth/me). Renders nothing when
// signed out or if the call fails; the page itself shows the sign-in prompt.

import { useEffect, useState } from "react";
import { api, useHasToken } from "@/lib/api";

export function UserName() {
  const hasToken = useHasToken();
  const [name, setName] = useState("");

  useEffect(() => {
    if (!hasToken) return;
    let stale = false;
    api<{ full_name: string }>("/auth/me")
      .then((me) => {
        if (!stale) setName(me.full_name);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [hasToken]);

  return <span className="hidden text-sm font-medium sm:inline">{hasToken ? name : ""}</span>;
}
