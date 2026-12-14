import type { ReactNode } from "react";
import type { Metadata } from "next";

// Wraps the landing page in `.landing`, which keeps Rostera's own colors
// whatever NEXT_PUBLIC_ACCENT_COLOR a site sets (see globals.css). Fonts and
// the rest of the look come from the root layout and the shared styles.

export const metadata: Metadata = {
  title: "Rostera · Attendance in seconds",
};

export default function LandingLayout({ children }: { children: ReactNode }) {
  return <div className="landing flex flex-1 flex-col">{children}</div>;
}
