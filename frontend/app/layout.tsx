import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthGuard } from "./auth-guard";
import { SiteHeader } from "./site-header";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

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
        <Suspense fallback={null}>
          <SiteHeader
            institutionName={institutionName}
            institutionLogo={institutionLogo}
          />
        </Suspense>
        <main className="flex flex-1 flex-col">
          <Suspense
            fallback={
              <p className="px-6 py-10" role="status">
                Loading…
              </p>
            }
          >
            <AuthGuard>{children}</AuthGuard>
          </Suspense>
        </main>
      </body>
    </html>
  );
}