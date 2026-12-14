"use client";

import { usePathname } from "next/navigation";
import { LogoutButton } from "./logout-button";
import { UserName } from "./user-name";

type SiteHeaderProps = {
  institutionName: string;
  institutionLogo?: string;
};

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
    <header className="flex items-center gap-3 border-b border-black/10 px-6 py-4 dark:border-white/15">
      {institutionLogo && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={institutionLogo} alt="" className="h-8 w-auto" />
          <span
            aria-hidden
            className="h-6 w-px bg-black/20 dark:bg-white/25"
          />
        </>
      )}

      <span className="text-lg font-semibold">{institutionName}</span>

      <div className="ml-auto flex items-center gap-3">
        <UserName />
        <LogoutButton />
      </div>
    </header>
  );
}
