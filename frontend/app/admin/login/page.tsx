import type { Metadata } from "next";
import { AdminLoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Administrator Login · Rostera",
};

export default function AdminLoginPage() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-8 px-6 pt-14 pb-8 sm:pt-20">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-foreground/60">
          ROSTERA PLATFORM
        </p>
        <h1 className="text-3xl font-bold tracking-tight">
          Administrator login
        </h1>
        <p className="text-base text-foreground/70">
          Sign in to manage institutions, subscriptions, and licenses.
        </p>
      </div>

      <AdminLoginForm />
    </div>
  );
}
