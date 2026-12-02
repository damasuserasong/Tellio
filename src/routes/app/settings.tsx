import { createFileRoute } from "@tanstack/react-router";
import { Check, Download, Save } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { useThemeAndPwa } from "@/components/pwa/ThemeAndPwaProvider";
import { BillingPanel, PushPanel } from "@/components/settings/BillingAndPush";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getPublicCatalogFn, getViewerFn, updateOwnerSettingsFn } from "@/lib/tellio-api";
import { DEFAULT_PLATFORM_PLANS, type PlanPackageRecord } from "@/lib/tellio-cms-defaults";

export const Route = createFileRoute("/app/settings")({
  head: () => ({
    meta: [{ title: "Profile & Settings — Tellio" }],
  }),
  component: OwnerSettingsPage,
});

function OwnerSettingsPage() {
  const { canInstallPwa, promptInstall } = useThemeAndPwa();
  const [displayName, setDisplayName] = React.useState("");
  const [bio, setBio] = React.useState("");
  const [themeColor, setThemeColor] = React.useState("#00C7B7");
  const [plan, setPlan] = React.useState<string>("free");
  const [availablePlans, setAvailablePlans] =
    React.useState<PlanPackageRecord[]>(DEFAULT_PLATFORM_PLANS);
  const [pushEnabled, setPushEnabled] = React.useState(true);
  const [emailEnabled, setEmailEnabled] = React.useState(true);
  const [digestFrequency, setDigestFrequency] = React.useState<
    "instant" | "daily" | "weekly" | "off"
  >("instant");
  const [showMessagePreview, setShowMessagePreview] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    void getViewerFn().then((v) => {
      if (!v) return;
      setDisplayName(v.profile.display_name);
      setBio(v.profile.bio);
      setThemeColor(v.profile.theme_color || "#00C7B7");
      setPlan(v.profile.plan || "free");
      if (v.notificationPrefs) {
        setPushEnabled(v.notificationPrefs.push_enabled);
        setEmailEnabled(v.notificationPrefs.email_enabled);
        setDigestFrequency(v.notificationPrefs.digest_frequency);
        setShowMessagePreview(v.notificationPrefs.show_message_preview);
      }
    });
    void getPublicCatalogFn().then((c) => {
      if (c.plans.length > 0) setAvailablePlans(c.plans);
    });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOwnerSettingsFn({
        data: {
          displayName,
          bio,
          themeColor,
          plan,
          pushEnabled,
          emailEnabled,
          digestFrequency,
          showMessagePreview,
        },
      });
      toast.success("Settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Profile, Notifications & Plan</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Customize how respondents see your public profile and how Tellio notifies you.
      </p>

      <form onSubmit={handleSave} className="mt-8 space-y-6">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <h2 className="text-base font-bold">Public Owner Profile</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Display name</Label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Accent color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border border-input bg-transparent p-0.5"
                />
                <Input
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="font-ui text-xs"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Short bio</Label>
            <Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <h2 className="text-base font-bold">Notifications & Privacy</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Web Push Notifications</p>
              <p className="text-xs text-muted-foreground">
                Alerts on new messages and replies (requires home-screen install on iOS).
              </p>
            </div>
            <Switch checked={pushEnabled} onCheckedChange={setPushEnabled} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Email Notifications & Digests</p>
              <p className="text-xs text-muted-foreground">
                Sent via Resend/SES when configured in environment.
              </p>
            </div>
            <Switch checked={emailEnabled} onCheckedChange={setEmailEnabled} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Include Message Preview in Alerts</p>
              <p className="text-xs text-muted-foreground">
                Off by default so lock-screen alerts only say "New message on your link".
              </p>
            </div>
            <Switch checked={showMessagePreview} onCheckedChange={setShowMessagePreview} />
          </div>

          <div className="space-y-1.5 pt-1">
            <Label>Delivery Cadence</Label>
            <select
              value={digestFrequency}
              onChange={(e) =>
                setDigestFrequency(e.target.value as "instant" | "daily" | "weekly" | "off")
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-64"
            >
              <option value="instant">Instant notification</option>
              <option value="daily">Daily digest</option>
              <option value="weekly">Weekly digest</option>
              <option value="off">In-app inbox badge only</option>
            </select>
          </div>

          {canInstallPwa && (
            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void promptInstall()}
              >
                <Download className="size-3.5" />
                Install Tellio PWA to Device
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <div>
            <h2 className="text-base font-bold">Your Package</h2>
            <p className="text-xs text-muted-foreground">
              {import.meta.env.PROD
                ? "Active subscription package managed via Paystack, Stripe, or Platform Admin."
                : "Development sandbox: click any CMS package tier below and save to test its live capabilities."}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {availablePlans.map((p) => {
              const active = plan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (!import.meta.env.PROD) setPlan(p.id);
                  }}
                  className={
                    active
                      ? "rounded-xl border-2 border-brand-teal bg-accent/45 p-3.5 text-left"
                      : "rounded-xl border border-border p-3.5 text-left hover:bg-secondary/40"
                  }
                >
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span>{p.name}</span>
                    {active && <Check className="size-4 text-brand-teal-deep" />}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{p.tagline}</p>
                </button>
              );
            })}
          </div>
        </div>

        <PushPanel />
        <BillingPanel plan={plan} />

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="size-4" />
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
