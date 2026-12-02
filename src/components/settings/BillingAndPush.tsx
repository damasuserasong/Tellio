import { Bell, BellOff, Check, CreditCard } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getBillingProvidersFn,
  getPublicCatalogFn,
  removePushSubscriptionFn,
  savePushSubscriptionFn,
  startCheckoutFn,
} from "@/lib/tellio-api";
import {
  computeYearlySavingsPercent,
  DEFAULT_PLATFORM_PLANS,
  formatMinorCurrency,
  type BillingInterval,
  type PlanPackageRecord,
} from "@/lib/tellio-cms-defaults";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export function PushPanel() {
  const [supported, setSupported] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    const ok = "serviceWorker" in navigator && "PushManager" in window;
    setSupported(ok);
    if (!ok) return;
    void navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setEnabled(Boolean(sub)))
      .catch(() => undefined);
  }, []);

  async function enable() {
    const vapidKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined;
    if (!vapidKey) {
      toast.error("Push notifications are not configured on this deployment.");
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error("Notification permission was not granted.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.["p256dh"] || !json.keys["auth"]) {
        throw new Error("Browser returned an incomplete push subscription.");
      }
      await savePushSubscriptionFn({
        data: {
          endpoint: json.endpoint,
          p256dh: json.keys["p256dh"],
          auth: json.keys["auth"],
          userAgent: navigator.userAgent,
        },
      });
      setEnabled(true);
      toast.success("Push notifications enabled on this device");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not enable push notifications");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscriptionFn({ data: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      setEnabled(false);
      toast.success("Push notifications turned off on this device");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not turn off push notifications");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-6">
      <div>
        <h2 className="text-base font-bold">Device Push Notifications</h2>
        <p className="text-xs text-muted-foreground">
          {supported
            ? "Alerts say only 'New message on your link' — never the message text."
            : "This browser does not support Web Push. On iPhone, install Tellio to the home screen first."}
        </p>
      </div>
      {supported &&
        (enabled ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void disable()}
          >
            <BellOff className="size-3.5" />
            Turn off on this device
          </Button>
        ) : (
          <Button type="button" size="sm" disabled={busy} onClick={() => void enable()}>
            <Bell className="size-3.5" />
            Enable on this device
          </Button>
        ))}
    </div>
  );
}

export function BillingPanel({ plan }: { plan: string }) {
  const [providers, setProviders] = React.useState<{ paystack: boolean; stripe: boolean } | null>(
    null,
  );
  const [plans, setPlans] = React.useState<PlanPackageRecord[]>(DEFAULT_PLATFORM_PLANS);
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  const [busy, setBusy] = React.useState<string | null>(null);

  React.useEffect(() => {
    void getBillingProvidersFn().then(setProviders);
    void getPublicCatalogFn().then((c) => {
      if (c.plans.length > 0) setPlans(c.plans);
    });
  }, []);

  async function checkout(provider: "paystack" | "stripe", targetPlanId: string) {
    setBusy(`${provider}:${targetPlanId}`);
    try {
      const { url } = await startCheckoutFn({
        data: { provider, plan: targetPlanId, interval },
      });
      window.location.assign(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start checkout");
      setBusy(null);
    }
  }

  const available = providers && (providers.paystack || providers.stripe);
  const paidTiers = plans.filter(
    (p) => p.id !== plan && (p.price_ghs_monthly > 0 || p.price_usd_monthly > 0),
  );

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-brand-teal-deep" />
          <h2 className="text-base font-bold">Upgrade your subscription package</h2>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-secondary/50 p-1 text-xs">
          <button
            type="button"
            onClick={() => setInterval("monthly")}
            className={`rounded-lg px-2.5 py-1 font-semibold transition ${
              interval === "monthly"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setInterval("yearly")}
            className={`rounded-lg px-2.5 py-1 font-semibold transition ${
              interval === "yearly" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Current package: <strong className="text-foreground uppercase">{plan}</strong>. Upgrades
        activate automatically via signed Paystack or Stripe webhooks.
      </p>

      {!available ? (
        <p className="rounded-xl bg-secondary/45 p-3 text-xs text-muted-foreground">
          Online checkout keys (Paystack / Stripe) are not configured on this deployment yet.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {paidTiers.map((tier) => {
            const ghsAmount =
              interval === "yearly" && tier.price_ghs_yearly > 0
                ? tier.price_ghs_yearly
                : tier.price_ghs_monthly;
            const usdAmount =
              interval === "yearly" && tier.price_usd_yearly > 0
                ? tier.price_usd_yearly
                : tier.price_usd_monthly;
            const savings = computeYearlySavingsPercent(
              tier.price_ghs_monthly,
              tier.price_ghs_yearly,
            );

            return (
              <div
                key={tier.id}
                className="flex flex-col justify-between rounded-xl border border-border p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{tier.name}</p>
                    {interval === "yearly" && savings > 0 && (
                      <Badge variant="secondary" className="text-[10px]">
                        Save {savings}%
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{tier.tagline}</p>
                  <p className="mt-2 font-ui text-sm font-extrabold">
                    {formatMinorCurrency(ghsAmount, "GHS")} /{" "}
                    {formatMinorCurrency(usdAmount, "USD")}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      /{interval === "yearly" ? "yr" : "mo"}
                    </span>
                  </p>
                  <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                    {tier.marketing_features
                      .filter((f) => f.included)
                      .slice(0, 3)
                      .map((f, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <Check className="size-3 text-brand-teal-deep" />
                          <span>{f.label}</span>
                        </li>
                      ))}
                  </ul>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {providers?.paystack && ghsAmount > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void checkout("paystack", tier.id)}
                    >
                      Paystack ({formatMinorCurrency(ghsAmount, "GHS")})
                    </Button>
                  )}
                  {providers?.stripe && usdAmount > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void checkout("stripe", tier.id)}
                    >
                      Stripe ({formatMinorCurrency(usdAmount, "USD")})
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
