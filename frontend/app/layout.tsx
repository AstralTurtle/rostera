import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthGuard } from "./auth-guard";
import { LogoutButton } from "./logout-button";
import { UserName } from "./user-name";
import { Suspense } from "react";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Institution branding. Each deployment serves one institution, so these are
// Docker build args (inlined at build time; a change needs a rebuild). Empty
// args arrive as "", hence || rather than ??.
const institutionName = process.env.NEXT_PUBLIC_INSTITUTION_NAME || "Rostera";
const institutionLogo = process.env.NEXT_PUBLIC_INSTITUTION_LOGO_URL;
const accentColor = process.env.NEXT_PUBLIC_ACCENT_COLOR;

export const metadata: Metadata = {
  title: "Rostera",
  description: "Class attendance with a temporary code",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      style={accentColor ? ({ "--accent": accentColor } as CSSProperties) : undefined}
    >
      <body className="min-h-full flex flex-col">
        <header className="flex items-center gap-3 border-b border-black/10 px-6 py-4 dark:border-white/15">
          {/* Logo slot: set NEXT_PUBLIC_INSTITUTION_LOGO_URL to show one. */}
          {institutionLogo && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- any URL, no next/image domain config */}
              <img src={institutionLogo} alt="" className="h-8 w-auto" />
              <span aria-hidden className="h-6 w-px bg-black/20 dark:bg-white/25" />
            </>
          )}
          <span className="text-lg font-semibold">{institutionName}</span>
          <div className="ml-auto flex items-center gap-3">
            <UserName />
            <LogoutButton />
          </div>
        </header>
        <main className="flex flex-1 flex-col">
<<<<<<< HEAD
          <Suspense fallback={<p role="status">Loading...</p>}>
=======
          {/* AuthGuard reads the URL (usePathname), which dynamic routes like
              /classes/[classId] only know at request time. Without this
              boundary `next build` fails on those routes. */}
          <Suspense fallback={<p className="px-6 py-10" role="status">Loading…</p>}>
>>>>>>> upstream/main
            <AuthGuard>{children}</AuthGuard>
          </Suspense>
        </main>
      </body>
    </html>
  );
}
