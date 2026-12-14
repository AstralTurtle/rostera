import type { ReactNode } from "react";
import type { Metadata } from "next";
import { Google_Sans_Flex, Inter } from "next/font/google";

// Fonts and the `.landing` scope for the landing page only (see globals.css).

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

export const metadata: Metadata = {
  title: "Rostera · Attendance in seconds",
};

export default function LandingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${inter.variable} ${googleSans.variable} landing flex flex-1 flex-col`}>
      {children}
    </div>
  );
}
