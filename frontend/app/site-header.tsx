"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHasToken } from "@/lib/api";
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
// Signed out (the login page): plain "Rostera", linking back to the landing
// page. Signed in: the institution's name and logo, linking to the courses.
export function SiteHeader({
  institutionName,
  institutionLogo,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const hasToken = useHasToken();

  // The landing page has its own header; admin pages have none.
  if (pathname === "/" || pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <header className="relative z-10 h-16 bg-background shadow-[0_1px_0_0_var(--foreground)]">
      <div className="shell flex h-full items-center gap-4">
        {/* hasToken is null until the browser has checked (and on the server
            render): show neither name then, so the wrong one never flashes. */}
        {hasToken === true && (
          <Link href="/courses" className="flex min-w-0 items-center gap-3 hover:opacity-70">
            {institutionLogo && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={institutionLogo} alt="" className="h-8 w-auto" />
                <span aria-hidden className="h-6 w-0.5 bg-foreground" />
              </>
            )}
            <Logo name={institutionName} />
          </Link>
        )}
        {hasToken === false && (
          <Link href="/" aria-label="Rostera home" className="flex min-w-0 items-center hover:opacity-70">
            <Logo />
          </Link>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-4">
          <UserName />
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
