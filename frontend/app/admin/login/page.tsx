import type { Metadata } from "next";
import { Logo } from "@/app/logo";
import { AdminLoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Administrator Login · Rostera",
};

// Admin pages have no site header, so the logo takes the first grid row and
// the card (7 cells wide, 8 tall) starts two rows down.
export default function AdminLoginPage() {
  return (
    <div className="shell flex flex-col items-center pb-16">
      <div className="flex h-16 items-center">
        <Logo />
      </div>
      <div className="relative mt-16 w-full max-w-[448px]">
        <span
          aria-hidden
          className="absolute -top-16 -right-16 hidden size-16 border-2 border-foreground bg-mint sm:block"
        />
        <div className="card flex min-h-[512px] flex-col">
          <div className="card-bar h-12">
            <span>Rostera platform</span>
            <span>Admin</span>
          </div>
          <div className="flex flex-1 flex-col gap-8 p-6 sm:p-8">
            <div className="flex flex-col gap-3">
              <h1 className="display text-4xl">Administrator login</h1>
              <p className="text-base">
                Sign in to manage institutions, subscriptions, and licenses.
              </p>
            </div>
            <AdminLoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}
