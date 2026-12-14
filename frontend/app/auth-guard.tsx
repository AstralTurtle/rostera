"use client";

// Route guard. The token is in localStorage, which the server (and proxy) can't
// read, so the check runs in the browser:
// - the landing page (/) and /admin pages are public
// - logged out on any other page but /login -> /login?next=<that page>
// - logged in on /login -> `next`, or the courses page
// The API still checks every request; this only decides what to show.

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useHasToken } from "@/lib/api";

const LOGIN_PATH = "/login";
const HOME_PATH = "/courses";

/**
 * The `next` query param, if it's a path on this site. Anything else (such as
 * "//evil.example" or "https://...") is ignored, so the login page can't be
 * used to redirect people off-site.
 */
export function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : HOME_PATH;
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const hasToken = useHasToken();
  const pathname = usePathname();
  const router = useRouter();
  const onLogin = pathname === LOGIN_PATH;
  // Pages anyone can see, signed in or not.
  const isPublic = pathname === "/" || pathname.startsWith("/admin");

  // Show the page only once we know it's the right one, so a logged-out user
  // never sees a flash of a page that is about to redirect.
  const allowed = isPublic || (hasToken !== null && hasToken !== onLogin);

  useEffect(() => {
    if (isPublic || hasToken === null || allowed) return;
    if (onLogin) {
      router.replace(nextPath());
    } else {
      const here = pathname + window.location.search;
      router.replace(`${LOGIN_PATH}?next=${encodeURIComponent(here)}`);
    }
  }, [hasToken, allowed, isPublic, onLogin, pathname, router]);

  // Always render children, hidden when not allowed: with Cache Components,
  // leaving them out drops the page from prerendering and Next can't validate
  // it (https://nextjs.org/docs/messages/instant-unrendered-segment). Pages
  // that fetch should still wait for useHasToken() to be true.
  return (
    <div className={allowed ? "flex flex-1 flex-col" : "hidden"} aria-hidden={!allowed}>
      {children}
    </div>
  );
}
