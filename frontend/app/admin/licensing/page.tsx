import type { Metadata } from "next";
import { LicensingDashboard } from "./licensing-dashboard";

export const metadata: Metadata = {
  title: "Licensing Dashboard · Rostera",
};

export default function LicensingPage() {
  return <LicensingDashboard />;
}
