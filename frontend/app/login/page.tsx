import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in · Rostera",
};

// Layout follows the "Login" mockup.
export default function LoginPage() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-8 px-6 pt-14 pb-8 sm:pt-20">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Log in</h1>
        <p className="text-base text-foreground/70">Use your school email and password.</p>
      </div>

      <LoginForm />
    </div>
  );
}
