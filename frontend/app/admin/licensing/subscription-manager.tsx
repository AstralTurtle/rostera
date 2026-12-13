"use client";

import { useState, type FormEvent } from "react";

type Institution = {
  institution_id: number;
  institution_name: string;
};

type Plan = {
  plan_id: number;
  plan_name: string;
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

type Props = {
  institutions: Institution[];
  plans: Plan[];
  subscriptions: Subscription[];
};

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function oneYearLater(date: string) {
  const result = new Date(`${date}T12:00:00`);
  result.setFullYear(result.getFullYear() + 1);
  return localDate(result);
}

function dayAfter(date: string) {
  const result = new Date(`${date}T12:00:00`);
  result.setDate(result.getDate() + 1);
  return localDate(result);
}

function reloadAfterSuccess() {
  window.setTimeout(() => window.location.reload(), 1800);
}

async function submitRequest(path: string, method: string, data: object) {
  const response = await fetch(`/api/admin/licensing/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!response.ok) {
    const detail = result?.detail;
    const message = Array.isArray(detail)
      ? detail
          .map((item) =>
            typeof item === "string"
              ? item
              : typeof item?.msg === "string"
                ? item.msg
                : JSON.stringify(item),
          )
          .filter(Boolean)
          .join("; ")
      : typeof detail === "string"
        ? detail
        : "The request could not be completed.";

    throw new Error(message || "The request could not be completed.");
  }

  return result;
}

export function SubscriptionManager({
  institutions,
  plans,
  subscriptions,
}: Props) {
  const today = localDate(new Date());

  const [institutionId, setInstitutionId] = useState(
    String(institutions[0]?.institution_id ?? ""),
  );
  const [planId, setPlanId] = useState(String(plans[0]?.plan_id ?? ""));
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(oneYearLater(today));

  const [renewalId, setRenewalId] = useState(
    String(subscriptions[0]?.subscription_id ?? ""),
  );
  const [renewalEndDate, setRenewalEndDate] = useState("");

  const [paymentSubscriptionId, setPaymentSubscriptionId] = useState(
    String(subscriptions[0]?.subscription_id ?? ""),
  );

  // Fall back to the first available record after async data loads.
  const selectedInstitutionId = institutions.some(
    (item) => String(item.institution_id) === institutionId,
  )
    ? institutionId
    : String(institutions[0]?.institution_id ?? "");

  const selectedPlanId = plans.some(
    (item) => String(item.plan_id) === planId,
  )
    ? planId
    : String(plans[0]?.plan_id ?? "");

  const selectedRenewalId = subscriptions.some(
    (item) => String(item.subscription_id) === renewalId,
  )
    ? renewalId
    : String(subscriptions[0]?.subscription_id ?? "");

  const selectedRenewalSubscription = subscriptions.find(
    (item) => String(item.subscription_id) === selectedRenewalId,
  );
  const renewalBaseDate =
    selectedRenewalSubscription &&
    selectedRenewalSubscription.end_date > today
      ? selectedRenewalSubscription.end_date
      : today;
  const renewalMinEndDate =
    selectedRenewalSubscription &&
    selectedRenewalSubscription.end_date >= today
      ? dayAfter(selectedRenewalSubscription.end_date)
      : today;
  const suggestedRenewalEndDate = oneYearLater(renewalBaseDate);
  const effectiveRenewalEndDate =
    renewalEndDate || suggestedRenewalEndDate;

  const selectedPaymentSubscriptionId = subscriptions.some(
    (item) => String(item.subscription_id) === paymentSubscriptionId,
  )
    ? paymentSubscriptionId
    : String(subscriptions[0]?.subscription_id ?? "");

  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function createSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("create");
    setError("");
    setSuccess("");

    try {
      await submitRequest("subscriptions", "POST", {
        institution_id: Number(selectedInstitutionId),
        plan_id: Number(selectedPlanId),
        start_date: startDate,
        end_date: endDate,
        status: "active",
      });

      setSuccess("Subscription created successfully.");
      reloadAfterSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create subscription.");
    } finally {
      setBusy("");
    }
  }

  async function renewSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("renew");
    setError("");
    setSuccess("");

    try {
      if (!selectedRenewalSubscription) {
        throw new Error("Select a valid subscription to renew.");
      }

      if (
        effectiveRenewalEndDate < renewalMinEndDate ||
        effectiveRenewalEndDate <= selectedRenewalSubscription.end_date
      ) {
        throw new Error(
          "The new end date must be after the current end date and cannot be in the past.",
        );
      }

      await submitRequest(
        `subscriptions/${selectedRenewalId}`,
        "PATCH",
        {
          end_date: effectiveRenewalEndDate,
          status: "active",
        },
      );

      setSuccess("Subscription renewed successfully.");
      reloadAfterSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to renew subscription.");
    } finally {
      setBusy("");
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("payment");
    setError("");
    setSuccess("");

    try {
      const subscription = subscriptions.find(
        (item) => item.subscription_id === Number(selectedPaymentSubscriptionId),
      );

      const plan = plans.find(
        (item) => item.plan_id === subscription?.plan_id,
      );

      if (!subscription || !plan) {
        throw new Error("Select a valid subscription and plan.");
      }

      await submitRequest("payments", "POST", {
        subscription_id: subscription.subscription_id,
        add_on_id: null,
        amount: plan.annual_fee,
        payment_reference: `MOCK-${Date.now()}`,
      });

      setSuccess("Mock payment recorded successfully.");
      reloadAfterSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record payment.");
    } finally {
      setBusy("");
    }
  }

  const label = "flex flex-col gap-2 text-sm font-semibold";
  const input =
    "h-12 w-full rounded-xl border border-black/15 bg-transparent px-3 font-normal dark:border-white/20";
  const button =
    "h-12 rounded-xl bg-accent px-4 font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-50";

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold">Subscription management</h2>
        <p className="mt-1 text-sm text-foreground/60">
          Create subscriptions, renew existing licenses, and record payments.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="rounded-xl border border-green-500/30 p-4 text-sm text-green-700 dark:text-green-400">
          {success}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={createSubscription}
          className="flex flex-col gap-4 rounded-2xl border border-black/10 p-5 dark:border-white/15"
        >
          <div>
            <h3 className="text-lg font-semibold">Create subscription</h3>
            <p className="mt-1 text-sm text-foreground/60">
              Assign a plan and licensing period to an institution.
            </p>
          </div>

          <label className={label}>
            Institution
            <select
              className={input}
              value={selectedInstitutionId}
              onChange={(event) => setInstitutionId(event.target.value)}
              required
              disabled={institutions.length === 0}
            >
              {institutions.map((item) => (
                <option key={item.institution_id} value={item.institution_id}>
                  {item.institution_name}
                </option>
              ))}
            </select>
          </label>

          <label className={label}>
            Plan
            <select
              className={input}
              value={selectedPlanId}
              onChange={(event) => setPlanId(event.target.value)}
              required
              disabled={plans.length === 0}
            >
              {plans.map((item) => (
                <option key={item.plan_id} value={item.plan_id}>
                  {item.plan_name} — ${Number(item.annual_fee).toFixed(2)}/year
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Start date
              <input
                className={input}
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />
            </label>

            <label className={label}>
              End date
              <input
                className={input}
                type="date"
                min={startDate}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                required
              />
            </label>
          </div>

          <button
            className={button}
            type="submit"
            disabled={busy !== "" || !institutions.length || !plans.length}
          >
            {busy === "create" ? "Creating…" : "Create subscription"}
          </button>
        </form>

        <form
          onSubmit={renewSubscription}
          className="flex flex-col gap-4 rounded-2xl border border-black/10 p-5 dark:border-white/15"
        >
          <div>
            <h3 className="text-lg font-semibold">Renew subscription</h3>
            <p className="mt-1 text-sm text-foreground/60">
              Extend an existing subscription and reactivate it.
            </p>
          </div>

          <label className={label}>
            Subscription
            <select
              className={input}
              value={selectedRenewalId}
              onChange={(event) => {
                setRenewalId(event.target.value);
                setRenewalEndDate("");
              }}
              required
              disabled={!subscriptions.length}
            >
              {subscriptions.map((item) => (
                <option key={item.subscription_id} value={item.subscription_id}>
                  #{item.subscription_id} — {item.institution_name} ({item.plan_name})
                </option>
              ))}
            </select>
          </label>

          <label className={label}>
            New end date
            <input
              className={input}
              type="date"
              min={renewalMinEndDate}
              value={effectiveRenewalEndDate}
              onChange={(event) => setRenewalEndDate(event.target.value)}
              required
            />
          </label>

          <button
            className={button}
            type="submit"
            disabled={busy !== "" || !subscriptions.length}
          >
            {busy === "renew" ? "Renewing…" : "Renew subscription"}
          </button>

          <p className="text-xs text-foreground/60">
            Renewal preserves the existing start date and updates the end date
            and status to active.
          </p>
        </form>

        <form
          onSubmit={recordPayment}
          className="flex flex-col gap-4 rounded-2xl border border-black/10 p-5 dark:border-white/15 lg:col-span-2"
        >
          <div>
            <h3 className="text-lg font-semibold">Record mock payment</h3>
            <p className="mt-1 text-sm text-foreground/60">
              Record a manual payment using the selected subscription&apos;s annual
              plan fee. No card is charged.
            </p>
          </div>

          <label className={`${label} max-w-xl`}>
            Subscription
            <select
              className={input}
              value={selectedPaymentSubscriptionId}
              onChange={(event) => setPaymentSubscriptionId(event.target.value)}
              required
              disabled={!subscriptions.length}
            >
              {subscriptions.map((item) => {
                const plan = plans.find((p) => p.plan_id === item.plan_id);

                return (
                  <option key={item.subscription_id} value={item.subscription_id}>
                    #{item.subscription_id} — {item.institution_name} —{" "}
                    {plan ? `$${Number(plan.annual_fee).toFixed(2)}` : "No plan"}
                  </option>
                );
              })}
            </select>
          </label>

          <button
            className={`${button} max-w-xl`}
            type="submit"
            disabled={busy !== "" || !subscriptions.length}
          >
            {busy === "payment" ? "Recording…" : "Record mock payment"}
          </button>
        </form>
      </div>
    </section>
  );
}
