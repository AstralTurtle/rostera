"use client";

// The landing page's Rostera logos (header and footer): clicking one scrolls
// back to the top and plays the page's entrance animations again.
//
// <Replayable> wraps the animated content; replaying remounts it, which
// restarts the CSS animations (hero) and resets the scroll-in reveals
// (service cards) so they fade up again on the way down.

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { Logo } from "../logo";

const REPLAY_EVENT = "rostera:replay";

export function Replayable({ children }: { children: ReactNode }) {
  const [run, setRun] = useState(0);

  useEffect(() => {
    const replay = () => setRun((n) => n + 1);
    window.addEventListener(REPLAY_EVENT, replay);
    return () => window.removeEventListener(REPLAY_EVENT, replay);
  }, []);

  return <div key={run}>{children}</div>;
}

/** Scroll to the top, then replay once the scroll has finished. */
function scrollUpAndReplay(e: MouseEvent<HTMLAnchorElement>) {
  // Let modified clicks (new tab, etc.) behave like a normal link.
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();

  const replay = () => window.dispatchEvent(new Event(REPLAY_EVENT));
  if (window.scrollY === 0) {
    replay();
    return;
  }

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    window.removeEventListener("scrollend", finish);
    replay();
  };
  window.addEventListener("scrollend", finish);
  // Browsers without `scrollend`, or a scroll the user interrupts.
  setTimeout(finish, 1200);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function HomeLogoLink() {
  return (
    <Link href="/welcome" aria-label="Rostera home" onClick={scrollUpAndReplay} className="w-fit hover:opacity-70">
      <Logo />
    </Link>
  );
}
