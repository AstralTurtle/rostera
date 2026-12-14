"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SubscriptionManager } from "./subscription-manager";

type Admin = {
  admin_id: number;
  email: string;
};

type Institution = {
  institution_id: number;
  institution_name: string;
  contact_email: string;
};

type Plan = {
  plan_id: number;
  plan_name: string;
  pricing_basis: string;
  annual_fee: number;
  max_instances: number;
};

type Subscription = {
  subscription_id: number;
  institution_id: number;
  institution_name: string;
  plan_id: number;
  plan_name: string;
  start_date: string;
  end_date: string;
  status: "active" | "expired" | "cancelled";
};

export function LicensingDashboard() {
  const router = useRouter();

  const [admin, setAdmin] = useState<Admin | null>(null);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [selectedInstitution, setSelectedInstitution] =
    useState<Institution | null>(null);
  const [licenseKey, setLicenseKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const request = useCallback(async (path: string) => {
    const response = await fetch(`/api/admin/licensing/${path}`, {
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.detail ?? "Unable to load licensing data.");
    }

    return result;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const [adminData, institutionData, planData, subscriptionData] =
          await Promise.all([
            request("admin/me"),
            request("institutions"),
            request("plans"),
            request("subscriptions"),
          ]);

        if (cancelled) return;

        setAdmin(adminData);
        setInstitutions(institutionData);
        setPlans(planData);
        setSubscriptions(subscriptionData);

        if (institutionData.length > 0) {
          setSelectedInstitution(institutionData[0]);
        }
      } catch (err) {
        if (cancelled) return;

        if (
          err instanceof Error &&
          err.message === "Administrator authentication required"
        ) {
          router.replace("/admin/login");
          return;
        }

        setError(
          err instanceof Error ? err.message : "Unable to load dashboard.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [request, router]);

  useEffect(() => {
    let cancelled = false;

    async function loadLicenseKey() {
      setLicenseKey("");

      if (!selectedInstitution) return;

      try {
        const result = await request(
          `institutions/${selectedInstitution.institution_id}/license-key`,
        );

        if (!cancelled) setLicenseKey(result.license_key);
      } catch {
        if (!cancelled) setLicenseKey("");
      }
    }

    loadLicenseKey();

    return () => {
      cancelled = true;
    };
  }, [selectedInstitution, request]);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  const institutionSubscriptions = subscriptions.filter(
    (subscription) =>
      subscription.institution_id === selectedInstitution?.institution_id,
  );

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);

  if (loading) {
    return (
      <div className="shell py-16">
        <p className="text-sm text-foreground/60">
          Loading licensing dashboard…
        </p>
      </div>
    );
  }

  return (
    <div className="shell flex flex-col gap-16 py-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="tag h-8">
            ROSTERA PLATFORM
          </p>
          <h1 className="display mt-4 text-4xl sm:text-5xl">
            Licensing dashboard
          </h1>
          <p className="mt-2 text-sm text-foreground/60">
            Manage institutions, plans, and subscriptions.
          </p>
        </div>

        <div className="flex items-center gap-4">
          {admin && (
            <span className="text-sm text-foreground/70">
              {admin.email}
            </span>
          )}
          <button
            onClick={logout}
            className="btn btn-dark btn-sm"
          >
            Sign out
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="field-error"
        >
          {error}
        </p>
      )}

      {/* Widths in whole grid cells with one-cell gutters, so the
          stat cards' edges stay on the page grid at every width. */}
      <div className="grid gap-16 md:grid-cols-3 lg:grid-cols-[256px_320px_256px] xl:grid-cols-3">
        {[
          { label: "Institutions", value: institutions.length, fill: "bg-pink" },
          { label: "Available plans", value: plans.length, fill: "bg-yellow" },
          { label: "Subscriptions", value: subscriptions.length, fill: "bg-mint" },
        ].map((item) => (
          <div
            key={item.label}
            className={`card p-5 ${item.fill}`}
          >
            <p className="font-mono text-sm uppercase">{item.label}</p>
            <p className="mt-2 font-display text-4xl font-black">{item.value}</p>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-5 card p-6">
        <div>
          <h2 className="display text-2xl">Institution details</h2>
          <p className="mt-1 text-sm text-foreground/60">
            Select an institution to view its licensing information.
          </p>
        </div>

        <label className="flex max-w-lg flex-col gap-2 text-sm font-semibold">
          Institution
          <select
            value={selectedInstitution?.institution_id ?? ""}
            onChange={(event) => {
              const institution = institutions.find(
                (item) =>
                  item.institution_id === Number(event.target.value),
              );
              setSelectedInstitution(institution ?? null);
            }}
            className="field"
          >
            {institutions.length === 0 && (
              <option value="">No institutions available</option>
            )}
            {institutions.map((institution) => (
              <option
                key={institution.institution_id}
                value={institution.institution_id}
              >
                {institution.institution_name}
              </option>
            ))}
          </select>
        </label>

        {selectedInstitution ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-sm text-foreground/60">Institution name</p>
              <p className="mt-1 font-semibold">
                {selectedInstitution.institution_name}
              </p>
            </div>

            <div>
              <p className="text-sm text-foreground/60">Contact email</p>
              <p className="mt-1 font-semibold">
                {selectedInstitution.contact_email}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-sm text-foreground/60">License key</p>
              {licenseKey ? (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <code className="break-all border border-foreground bg-yellow px-3 py-2 font-mono text-sm">
                    {licenseKey}
                  </code>
                  <button
                    onClick={() => navigator.clipboard.writeText(licenseKey)}
                    className="btn btn-sm"
                  >
                    Copy key
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-sm text-foreground/60">
                  Loading license key…
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-foreground/60">
            No institution has been created yet.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-5 card p-6">
        <div>
          <h2 className="display text-2xl">Subscription details</h2>
          <p className="mt-1 text-sm text-foreground/60">
            Plans, pricing, instance limits, and subscription periods.
          </p>
        </div>

        {institutionSubscriptions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-foreground font-mono text-xs uppercase">
                  <th className="py-3 pr-4">Plan</th>
                  <th className="py-3 pr-4">Annual fee</th>
                  <th className="py-3 pr-4">Max instances</th>
                  <th className="py-3 pr-4">Start date</th>
                  <th className="py-3 pr-4">End date</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {institutionSubscriptions.map((subscription) => {
                  const plan = plans.find(
                    (item) => item.plan_id === subscription.plan_id,
                  );

                  return (
                    <tr
                      key={subscription.subscription_id}
                      className="border-b border-foreground/20 last:border-0"
                    >
                      <td className="py-4 pr-4 font-semibold">
                        {subscription.plan_name}
                      </td>
                      <td className="py-4 pr-4">
                        {plan ? formatCurrency(plan.annual_fee) : "—"}
                      </td>
                      <td className="py-4 pr-4">
                        {plan?.max_instances ?? "—"}
                      </td>
                      <td className="py-4 pr-4">
                        {subscription.start_date}
                      </td>
                      <td className="py-4 pr-4">
                        {subscription.end_date}
                      </td>
                      <td className="py-4 capitalize">
                        {subscription.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-foreground/60">
            No subscriptions found for this institution.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-4 card p-6">
        <h2 className="display text-2xl">Available plans</h2>

        {plans.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div
                key={plan.plan_id}
                className="border-2 border-foreground bg-background p-4"
              >
                <h3 className="font-display text-xl font-black">{plan.plan_name}</h3>
                <p className="mt-3 font-display text-3xl font-black">
                  {formatCurrency(plan.annual_fee)}
                  <span className="text-sm font-normal text-foreground/60">
                    {" "}
                    / year
                  </span>
                </p>
                <p className="mt-2 text-sm text-foreground/60">
                  {plan.pricing_basis.replace("_", " ")}
                </p>
                <p className="mt-1 text-sm text-foreground/60">
                  Maximum instances: {plan.max_instances}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-foreground/60">
            No plans have been configured yet.
          </p>
        )}
      </section>

      <SubscriptionManager
        institutions={institutions}
        plans={plans}
        subscriptions={subscriptions}
      />
    </div>
  );
}
