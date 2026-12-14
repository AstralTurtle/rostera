import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { Geist_Mono, Google_Sans_Flex, Inter } from "next/font/google";
import "./globals.css";
import { AuthGuard } from "./auth-guard";
import { SiteHeader } from "./site-header";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Headings. Variable, with a width axis for the wide uppercase display style.
const googleSans = Google_Sans_Flex({
  variable: "--font-google-sans",
  subsets: ["latin"],
  weight: "variable",
  axes: ["wdth"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const institutionName = process.env.NEXT_PUBLIC_INSTITUTION_NAME || "Rostera";
const institutionLogo = process.env.NEXT_PUBLIC_INSTITUTION_LOGO_URL;
// The school's color for main buttons (see --primary in globals.css).
const accentColor = process.env.NEXT_PUBLIC_ACCENT_COLOR;

/**
 * Black or white, whichever reads better on `color` (WCAG contrast). Only
 * hex colors (#rgb or #rrggbb) can be measured; anything else gets white.
 */
function textColorFor(color: string): string {
  const hex = color.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return "#ffffff";
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white vs. with black; pick the larger.
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

const brandStyle = accentColor
  ? ({ "--primary": accentColor, "--primary-foreground": textColorFor(accentColor) } as CSSProperties)
  : undefined;

export const metadata: Metadata = {
  title: "Rostera",
  description: "Class attendance with a temporary code",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${googleSans.variable} ${geistMono.variable} h-full antialiased`}
      style={brandStyle}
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
              <p className="shell py-16" role="status">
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
