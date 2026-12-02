import { Bell, BellOff, CreditCard } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  getBillingProvidersFn,
  removePushSubscriptionFn,
  savePushSubscriptionFn,
  startCheckoutFn,
} from "@/lib/tellio-api";
import type { PlanTier } from "@/lib/tellio-rules";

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

export function BillingPanel({ plan }: { plan: PlanTier }) {
  const [providers, setProviders] = React.useState<{ paystack: boolean; stripe: boolean } | null>(
    null,
  );
  const [busy, setBusy] = React.useState<string | null>(null);

  React.useEffect(() => {
    void getBillingProvidersFn().then(setProviders);
  }, []);

  async function checkout(provider: "paystack" | "stripe", target: "pro" | "business") {
    setBusy(`${provider}:${target}`);
    try {
      const { url } = await startCheckoutFn({ data: { provider, plan: target } });
      window.location.assign(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start checkout");
      setBusy(null);
    }
  }

  const available = providers && (providers.paystack || providers.stripe);

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
      <div className="flex items-center gap-2">
        <CreditCard className="size-4 text-brand-teal-deep" />
        <h2 className="text-base font-bold">Upgrade your plan</h2>
      </div>
      <p className="text-xs text-muted-foreground">
        Current plan: <strong className="text-foreground uppercase">{plan}</strong>. Plans change
        only after a verified payment.
      </p>

      {!available ? (
        <p className="rounded-xl bg-secondary/45 p-3 text-xs text-muted-foreground">
          Online checkout is not configured on this deployment yet.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["pro", "business"] as const)
            .filter((target) => target !== plan)
            .map((target) => (
              <div key={target} className="rounded-xl border border-border p-4">
                <p className="text-sm font-bold capitalize">{target}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {providers?.paystack && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void checkout("paystack", target)}
                    >
                      Pay with Paystack (GHS)
                    </Button>
                  )}
                  {providers?.stripe && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void checkout("stripe", target)}
                    >
                      Pay with Stripe
                    </Button>
                  )}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
