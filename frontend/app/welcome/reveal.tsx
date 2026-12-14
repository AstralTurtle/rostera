"use client";

// Fades an element up the first time it scrolls into view, like the Lovable
// landing page's framer-motion `whileInView` (opacity 0 -> 1, y 20 -> 0, once).
// Skipped for people who ask for reduced motion.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export function Reveal({
  as: Tag = "div",
  delay = 0,
  className = "",
  children,
}: {
  as?: "div" | "article" | "li";
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<"idle" | "hidden" | "shown">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Hide it, then show it once it's in view (straight away if it already is).
    setState("hidden");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setState("shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const style: CSSProperties =
    state === "idle"
      ? {}
      : {
          opacity: state === "shown" ? 1 : 0,
          transform: state === "shown" ? "none" : "translateY(20px)",
          transition: "opacity 500ms ease-out, transform 500ms ease-out",
          transitionDelay: `${delay}ms`,
        };

  return (
    <Tag ref={ref as never} className={className} style={style}>
      {children}
    </Tag>
  );
}
