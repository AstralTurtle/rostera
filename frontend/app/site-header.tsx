"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./logo";
import { LogoutButton } from "./logout-button";
import { UserName } from "./user-name";

type SiteHeaderProps = {
  institutionName: string;
  institutionLogo?: string;
};

// Exactly one grid cell (64px) tall. The bottom rule is a shadow rather than a
// border, so it lands on the page grid's first horizontal line instead of
// pushing everything below it 1px off the grid.
//
// Always the school's name (and logo, if set), signed in or not: the login
// page is the first thing a school's students see.
export function SiteHeader({
  institutionName,
  institutionLogo,
}: SiteHeaderProps) {
  const pathname = usePathname();

  // The admin UI and the landing page (app/welcome) have their own headers.
  if (pathname.startsWith("/admin") || pathname === "/welcome") {
    return null;
  }

  return (
    <header className="relative z-10 h-16 bg-background shadow-[0_1px_0_0_var(--foreground)]">
      <div className="shell flex h-full items-center gap-4">
        <Link href="/" className="flex min-w-0 items-center gap-3 hover:opacity-70">
          {institutionLogo && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={institutionLogo} alt="" className="h-8 w-auto" />
              <span aria-hidden className="h-6 w-0.5 bg-foreground" />
            </>
          )}
          <Logo name={institutionName} />
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-4">
          <UserName />
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
