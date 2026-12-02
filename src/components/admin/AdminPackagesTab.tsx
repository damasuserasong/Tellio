import { Check, PackagePlus, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { deleteAdminPlanFn, saveAdminPlanFn } from "@/lib/tellio-api";
import {
  computeYearlySavingsPercent,
  formatMinorCurrency,
  type PlanEntitlements,
  type PlanMarketingFeature,
  type PlanPackageRecord,
} from "@/lib/tellio-cms-defaults";
import { normalizeSlug } from "@/lib/tellio-rules";

const PROTECTED_IDS = new Set(["free", "pro", "business"]);

function createBlankCustomPackage(sortOrder: number): Omit<PlanPackageRecord, "updated_at"> {
  return {
    id: "campus-club",
    name: "Campus Club",
    tagline: "Discounted Pro access for verified student clubs & societies",
    badge_text: "Student Societies",
    cta_label: "Join Campus Tier",
    is_highlighted: false,
    is_public: true,
    sort_order: sortOrder,
    price_ghs_monthly: 2500,
    price_ghs_yearly: 24000,
    price_usd_monthly: 300,
    price_usd_yearly: 2800,
    paystack_plan_monthly: null,
    paystack_plan_yearly: null,
    stripe_price_monthly: null,
    stripe_price_yearly: null,
    marketing_features: [
      { label: "Up to 10 active club links & QR posters", included: true },
      { label: "Approval-first & Named-only modes", included: true },
      { label: "Curated public Q&A feed", included: true },
      { label: "Unwatermarked reply share cards", included: true },
    ],
    entitlements: {
      maxPersonalLinks: 10,
      monthlyMessageCap: null,
      allowsApprovalAndNamedModes: true,
      allowsCuratedFeed: true,
      watermarkedShareCards: false,
      allowsCustomBranding: true,
      allowsQrExport: true,
      allowsOrganizations: false,
      maxOrgMembers: 1,
      allowsStructuredForms: false,
      allowsCsvExport: false,
      allowsEscalationRules: false,
    },
  };
}

function toMajorInput(minor: number): string {
  return String(Number((minor / 100).toFixed(2)));
}

function toMinorUnits(raw: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

export function AdminPackagesTab({
  plans,
  onRefresh,
}: {
  plans: PlanPackageRecord[];
  onRefresh: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = React.useState<string>(plans[0]?.id ?? "pro");
  const [isCreatingNew, setIsCreatingNew] = React.useState(false);
  const [draft, setDraft] = React.useState<Omit<PlanPackageRecord, "updated_at">>(() => {
    const initial = plans.find((p) => p.id === "pro") ?? plans[0];
    return initial ? structuredClone(initial) : createBlankCustomPackage(plans.length + 1);
  });
  const [ghsMonthlyMajor, setGhsMonthlyMajor] = React.useState(() =>
    toMajorInput(draft.price_ghs_monthly),
  );
  const [ghsYearlyMajor, setGhsYearlyMajor] = React.useState(() =>
    toMajorInput(draft.price_ghs_yearly),
  );
  const [usdMonthlyMajor, setUsdMonthlyMajor] = React.useState(() =>
    toMajorInput(draft.price_usd_monthly),
  );
  const [usdYearlyMajor, setUsdYearlyMajor] = React.useState(() =>
    toMajorInput(draft.price_usd_yearly),
  );
  const [saving, setSaving] = React.useState(false);

  const selectExistingPlan = React.useCallback(
    (planId: string) => {
      const found = plans.find((p) => p.id === planId);
      if (!found) return;
      setIsCreatingNew(false);
      setSelectedId(found.id);
      const cloned = structuredClone(found);
      setDraft(cloned);
      setGhsMonthlyMajor(toMajorInput(cloned.price_ghs_monthly));
      setGhsYearlyMajor(toMajorInput(cloned.price_ghs_yearly));
      setUsdMonthlyMajor(toMajorInput(cloned.price_usd_monthly));
      setUsdYearlyMajor(toMajorInput(cloned.price_usd_yearly));
    },
    [plans],
  );

  function handleStartNewPackage() {
    const next = createBlankCustomPackage(plans.length + 1);
    setIsCreatingNew(true);
    setSelectedId("__new__");
    setDraft(next);
    setGhsMonthlyMajor(toMajorInput(next.price_ghs_monthly));
    setGhsYearlyMajor(toMajorInput(next.price_ghs_yearly));
    setUsdMonthlyMajor(toMajorInput(next.price_usd_monthly));
    setUsdYearlyMajor(toMajorInput(next.price_usd_yearly));
  }

  function updateEntitlement<K extends keyof PlanEntitlements>(key: K, value: PlanEntitlements[K]) {
    setDraft((prev) => ({
      ...prev,
      entitlements: {
        ...prev.entitlements,
        [key]: value,
      },
    }));
  }

  function updateFeature(index: number, patch: Partial<PlanMarketingFeature>) {
    setDraft((prev) => ({
      ...prev,
      marketing_features: prev.marketing_features.map((f, i) =>
        i === index ? { ...f, ...patch } : f,
      ),
    }));
  }

  async function handleSavePackage(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Omit<PlanPackageRecord, "updated_at"> = {
        ...draft,
        price_ghs_monthly: toMinorUnits(ghsMonthlyMajor),
        price_ghs_yearly: toMinorUnits(ghsYearlyMajor),
        price_usd_monthly: toMinorUnits(usdMonthlyMajor),
        price_usd_yearly: toMinorUnits(usdYearlyMajor),
      };
      const saved = await saveAdminPlanFn({ data: payload });
      await onRefresh();
      setIsCreatingNew(false);
      setSelectedId(saved.id);
      toast.success(`Saved package "${saved.name}" (${saved.id})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save package");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCustom() {
    if (PROTECTED_IDS.has(draft.id)) return;
    setSaving(true);
    try {
      await deleteAdminPlanFn({ data: { planId: draft.id } });
      await onRefresh();
      const firstId = plans[0]?.id ?? "free";
      selectExistingPlan(firstId);
      toast.success(`Deleted custom package "${draft.id}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete package");
    } finally {
      setSaving(false);
    }
  }

  const ghsSavings = computeYearlySavingsPercent(
    toMinorUnits(ghsMonthlyMajor),
    toMinorUnits(ghsYearlyMajor),
  );
  const usdSavings = computeYearlySavingsPercent(
    toMinorUnits(usdMonthlyMajor),
    toMinorUnits(usdYearlyMajor),
  );
  const isProtected = !isCreatingNew && PROTECTED_IDS.has(draft.id);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Rail: Package Selector */}
      <div className="space-y-3 lg:col-span-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
            Platform Packages ({plans.length})
          </h2>
          <Button type="button" size="sm" variant="outline" onClick={handleStartNewPackage}>
            <PackagePlus className="size-3.5" />
            New Tier
          </Button>
        </div>

        <div className="space-y-2">
          {plans.map((p) => {
            const active = !isCreatingNew && selectedId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectExistingPlan(p.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-brand-teal bg-brand-teal/10 shadow-xs"
                    : "border-border bg-card hover:border-brand-teal/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{p.name}</span>
                    {p.is_highlighted && (
                      <Badge className="bg-brand-teal text-[10px] text-[#071114]">Featured</Badge>
                    )}
                  </div>
                  <Badge variant={p.is_public ? "secondary" : "outline"} className="text-[10px]">
                    {p.is_public ? "Public" : "Hidden"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{p.tagline}</p>
                <div className="mt-2.5 flex items-center justify-between font-ui text-xs font-semibold">
                  <span>
                    {formatMinorCurrency(p.price_ghs_monthly, "GHS")}/mo •{" "}
                    {formatMinorCurrency(p.price_usd_monthly, "USD")}/mo
                  </span>
                  <span className="text-muted-foreground">slug: {p.id}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Column: Package Editor */}
      <form
        onSubmit={handleSavePackage}
        className="space-y-6 rounded-2xl border border-border bg-card p-6 lg:col-span-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-brand-teal-deep" />
              <h3 className="text-lg font-extrabold">
                {isCreatingNew ? "Create Custom Package Tier" : `Editing "${draft.name}"`}
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Changes immediately update landing pricing cards, Paystack/Stripe checkout totals, and
              server-side link/feature entitlements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isProtected && !isCreatingNew && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={saving}
                onClick={() => void handleDeleteCustom()}
              >
                <Trash2 className="size-3.5" />
                Delete Tier
              </Button>
            )}
            <Button type="submit" size="sm" disabled={saving}>
              <Save className="size-3.5" />
              {saving ? "Saving..." : "Save Package"}
            </Button>
          </div>
        </div>

        {/* Identity & Display */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Package display name</Label>
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Slug ID {isProtected ? "(Core tier)" : ""}</Label>
            <Input
              value={draft.id}
              disabled={isProtected}
              onChange={(e) => setDraft({ ...draft, id: normalizeSlug(e.target.value) })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Display sort order</Label>
            <Input
              type="number"
              value={draft.sort_order}
              onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 1 })}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Audience tagline</Label>
            <Input
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Badge pill text (optional)</Label>
            <Input
              placeholder="e.g. Creators & Clubs"
              value={draft.badge_text ?? ""}
              onChange={(e) => setDraft({ ...draft, badge_text: e.target.value || null })}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>CTA button label</Label>
            <Input
              value={draft.cta_label}
              onChange={(e) => setDraft({ ...draft, cta_label: e.target.value })}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5">
            <div>
              <p className="text-xs font-semibold">Show on Public Pricing</p>
              <p className="text-[11px] text-muted-foreground">Visible on landing & billing</p>
            </div>
            <Switch
              checked={draft.is_public}
              onCheckedChange={(v) => setDraft({ ...draft, is_public: v })}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5">
            <div>
              <p className="text-xs font-semibold">Highlight Card</p>
              <p className="text-[11px] text-muted-foreground">Teal border accent</p>
            </div>
            <Switch
              checked={draft.is_highlighted}
              onCheckedChange={(v) => setDraft({ ...draft, is_highlighted: v })}
            />
          </div>
        </div>

        {/* Multi-Currency Pricing & Gateways */}
        <div className="space-y-3 rounded-xl border border-border bg-secondary/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold tracking-wider uppercase">
              Prices & Payment Gateway Codes (GHS Paystack & USD Stripe)
            </h4>
            <div className="flex gap-2 text-[11px]">
              {ghsSavings > 0 && <Badge variant="secondary">GHS Yearly saves {ghsSavings}%</Badge>}
              {usdSavings > 0 && <Badge variant="secondary">USD Yearly saves {usdSavings}%</Badge>}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">GHS Monthly (GH₵)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={ghsMonthlyMajor}
                onChange={(e) => setGhsMonthlyMajor(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">GHS Yearly (GH₵)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={ghsYearlyMajor}
                onChange={(e) => setGhsYearlyMajor(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">USD Monthly ($)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={usdMonthlyMajor}
                onChange={(e) => setUsdMonthlyMajor(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">USD Yearly ($)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={usdYearlyMajor}
                onChange={(e) => setUsdYearlyMajor(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 pt-1 sm:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Paystack Monthly Code</Label>
              <Input
                placeholder="PLN_... (optional)"
                value={draft.paystack_plan_monthly ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, paystack_plan_monthly: e.target.value.trim() || null })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Paystack Yearly Code</Label>
              <Input
                placeholder="PLN_... (optional)"
                value={draft.paystack_plan_yearly ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, paystack_plan_yearly: e.target.value.trim() || null })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Stripe Monthly Price ID</Label>
              <Input
                placeholder="price_... (optional)"
                value={draft.stripe_price_monthly ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, stripe_price_monthly: e.target.value.trim() || null })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Stripe Yearly Price ID</Label>
              <Input
                placeholder="price_... (optional)"
                value={draft.stripe_price_yearly ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, stripe_price_yearly: e.target.value.trim() || null })
                }
              />
            </div>
          </div>
        </div>

        {/* Live Server-Enforced Entitlements */}
        <div className="space-y-3 rounded-xl border border-border p-4">
          <h4 className="text-xs font-bold tracking-wider uppercase">
            Live Server-Enforced Feature Entitlements
          </h4>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Max Personal Links</Label>
              <Input
                type="number"
                min="1"
                value={draft.entitlements.maxPersonalLinks}
                onChange={(e) =>
                  updateEntitlement("maxPersonalLinks", Math.max(1, Number(e.target.value) || 1))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Monthly Message Cap (blank = ∞)</Label>
              <Input
                type="number"
                min="0"
                placeholder="Unlimited"
                value={draft.entitlements.monthlyMessageCap ?? ""}
                onChange={(e) =>
                  updateEntitlement(
                    "monthlyMessageCap",
                    e.target.value ? Number(e.target.value) : null,
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max Org Team Seats</Label>
              <Input
                type="number"
                min="1"
                value={draft.entitlements.maxOrgMembers}
                onChange={(e) =>
                  updateEntitlement("maxOrgMembers", Math.max(1, Number(e.target.value) || 1))
                }
              />
            </div>
          </div>

          <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
            {(
              [
                ["allowsApprovalAndNamedModes", "Approval-first & Named-only link modes"],
                ["allowsCuratedFeed", "Curated public Q&A feed publishing"],
                ["watermarkedShareCards", "Watermark PNG reply share cards"],
                ["allowsCustomBranding", "Custom profile & card brand colors"],
                ["allowsQrExport", "Downloadable SVG/PNG QR posters"],
                ["allowsOrganizations", "Create Business Suite workspaces"],
                ["allowsStructuredForms", "Structured 1–5 rating & choice forms"],
                ["allowsCsvExport", "Audited CSV feedback exports"],
                ["allowsEscalationRules", "Urgent keyword escalation rules"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
              >
                <span className="font-medium">{label}</span>
                <Switch
                  checked={draft.entitlements[key]}
                  onCheckedChange={(v) => updateEntitlement(key, v)}
                />
              </label>
            ))}
          </div>
        </div>

        {/* Marketing Feature Checklist */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold tracking-wider uppercase">
              Pricing Card Feature Checklist ({draft.marketing_features.length})
            </h4>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setDraft({
                  ...draft,
                  marketing_features: [
                    ...draft.marketing_features,
                    { label: "New package capability", included: true },
                  ],
                })
              }
            >
              <Plus className="size-3.5" />
              Add Feature Row
            </Button>
          </div>

          <div className="space-y-2">
            {draft.marketing_features.map((feat, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateFeature(idx, { included: !feat.included })}
                  title={feat.included ? "Included in tier" : "Shown as excluded"}
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                    feat.included
                      ? "border-brand-teal bg-brand-teal/15 text-brand-teal-deep"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  <Check className="size-3.5" />
                </button>
                <Input
                  value={feat.label}
                  onChange={(e) => updateFeature(idx, { label: e.target.value })}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      marketing_features: draft.marketing_features.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
