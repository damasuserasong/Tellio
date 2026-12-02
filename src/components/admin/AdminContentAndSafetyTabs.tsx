import { Dices, FileText, Megaphone, Plus, Save, Shield, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { manageAdminPromptsFn, saveAdminLegalDocFn, saveAdminSettingsFn } from "@/lib/tellio-api";
import type {
  CrisisHelpline,
  LegalDocRecord,
  LegalDocSection,
  PlatformSettingsRecord,
  PromptItemRecord,
} from "@/lib/tellio-cms-defaults";

export function AdminContentAndSafetyTab({
  settings,
  prompts,
  legalDocs,
  onRefresh,
}: {
  settings: PlatformSettingsRecord;
  prompts: PromptItemRecord[];
  legalDocs: Record<"anonymity" | "privacy" | "terms", LegalDocRecord>;
  onRefresh: () => Promise<void>;
}) {
  const [announcementEnabled, setAnnouncementEnabled] = React.useState(
    settings.announcement_enabled,
  );
  const [announcementText, setAnnouncementText] = React.useState(settings.announcement_text);
  const [announcementLinkLabel, setAnnouncementLinkLabel] = React.useState(
    settings.announcement_link_label,
  );
  const [announcementLinkUrl, setAnnouncementLinkUrl] = React.useState(
    settings.announcement_link_url,
  );
  const [heroBadge, setHeroBadge] = React.useState(settings.hero_badge);
  const [heroPrefix, setHeroPrefix] = React.useState(settings.hero_headline_prefix);
  const [heroAccent, setHeroAccent] = React.useState(settings.hero_headline_accent);
  const [heroSubheadline, setHeroSubheadline] = React.useState(settings.hero_subheadline);
  const [blockedKeywordsRaw, setBlockedKeywordsRaw] = React.useState(
    settings.global_blocked_keywords.join(", "),
  );
  const [rateIp, setRateIp] = React.useState(settings.rate_limit_ip_5m);
  const [rateDevice, setRateDevice] = React.useState(settings.rate_limit_device_5m);
  const [helplines, setHelplines] = React.useState<CrisisHelpline[]>(() =>
    structuredClone(settings.helplines),
  );
  const [savingSettings, setSavingSettings] = React.useState(false);

  const [newPromptText, setNewPromptText] = React.useState("");
  const [newPromptCategory, setNewPromptCategory] = React.useState<
    "general" | "creator" | "campus" | "workplace"
  >("general");

  const [selectedLegalSlug, setSelectedLegalSlug] = React.useState<
    "anonymity" | "privacy" | "terms"
  >("anonymity");
  const [legalDraft, setLegalDraft] = React.useState<LegalDocRecord>(() =>
    structuredClone(legalDocs.anonymity),
  );
  const [savingLegal, setSavingLegal] = React.useState(false);

  function selectLegalDoc(slug: "anonymity" | "privacy" | "terms") {
    setSelectedLegalSlug(slug);
    setLegalDraft(structuredClone(legalDocs[slug]));
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveAdminSettingsFn({
        data: {
          announcement_enabled: announcementEnabled,
          announcement_text: announcementText,
          announcement_link_label: announcementLinkLabel,
          announcement_link_url: announcementLinkUrl,
          hero_badge: heroBadge,
          hero_headline_prefix: heroPrefix,
          hero_headline_accent: heroAccent,
          hero_subheadline: heroSubheadline,
          global_blocked_keywords_raw: blockedKeywordsRaw,
          rate_limit_ip_5m: rateIp,
          rate_limit_device_5m: rateDevice,
          helplines,
        },
      });
      await onRefresh();
      toast.success("Saved site copy, safety thresholds, and crisis helplines");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save platform settings");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleAddPrompt(e: React.FormEvent) {
    e.preventDefault();
    if (!newPromptText.trim()) return;
    try {
      await manageAdminPromptsFn({
        data: { kind: "add", text: newPromptText.trim(), category: newPromptCategory },
      });
      setNewPromptText("");
      await onRefresh();
      toast.success("Added prompt to Dice library");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add prompt");
    }
  }

  function updateLegalSection(idx: number, patch: Partial<LegalDocSection>) {
    setLegalDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  }

  async function handleSaveLegal(e: React.FormEvent) {
    e.preventDefault();
    setSavingLegal(true);
    try {
      await saveAdminLegalDocFn({
        data: {
          slug: selectedLegalSlug,
          title: legalDraft.title,
          subtitle: legalDraft.subtitle,
          version: legalDraft.version,
          effective_date: legalDraft.effective_date,
          sections: legalDraft.sections,
        },
      });
      await onRefresh();
      toast.success(`Published /${selectedLegalSlug} v${legalDraft.version}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save legal document");
    } finally {
      setSavingLegal(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* 1. Site Announcement, Hero Copy, Global Moderation & Helplines */}
      <form
        onSubmit={handleSaveSettings}
        className="space-y-6 rounded-2xl border border-border bg-card p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <Megaphone className="size-4 text-brand-teal-deep" />
            <div>
              <h3 className="text-base font-extrabold">
                Announcement Banner, Landing Copy & Global Safety Rules
              </h3>
              <p className="text-xs text-muted-foreground">
                Configure top-of-site announcements, homepage hero messaging, platform-wide blocked
                terms, 5-minute rate limits, and crisis support helplines.
              </p>
            </div>
          </div>
          <Button type="submit" size="sm" disabled={savingSettings}>
            <Save className="size-3.5" />
            {savingSettings ? "Saving..." : "Save Site & Safety Settings"}
          </Button>
        </div>

        <div className="rounded-xl border border-border bg-secondary/30 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase">Global Top Announcement Banner</p>
              <p className="text-[11px] text-muted-foreground">
                Displayed above the landing navigation bar when active
              </p>
            </div>
            <Switch checked={announcementEnabled} onCheckedChange={setAnnouncementEnabled} />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Banner message</Label>
              <Input
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">CTA label</Label>
              <Input
                value={announcementLinkLabel}
                onChange={(e) => setAnnouncementLinkLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">CTA URL</Label>
              <Input
                value={announcementLinkUrl}
                onChange={(e) => setAnnouncementLinkUrl(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Hero trust badge</Label>
            <Input value={heroBadge} onChange={(e) => setHeroBadge(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Headline line 1</Label>
            <Input value={heroPrefix} onChange={(e) => setHeroPrefix(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Headline teal accent</Label>
            <Input value={heroAccent} onChange={(e) => setHeroAccent(e.target.value)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Hero subheadline</Label>
          <Textarea
            rows={2}
            value={heroSubheadline}
            onChange={(e) => setHeroSubheadline(e.target.value)}
          />
        </div>

        <div className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="flex items-center gap-1.5 text-xs">
              <Shield className="size-3.5 text-brand-teal-deep" />
              <span>Global Blocked Keywords (comma-separated, auto-held across all links)</span>
            </Label>
            <Input
              placeholder="doxx, swatting, blackmail..."
              value={blockedKeywordsRaw}
              onChange={(e) => setBlockedKeywordsRaw(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Max Submissions / IP (5m)</Label>
            <Input
              type="number"
              min="3"
              value={rateIp}
              onChange={(e) => setRateIp(Number(e.target.value) || 20)}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Max Submissions / Device (5m)</Label>
            <Input
              type="number"
              min="2"
              value={rateDevice}
              onChange={(e) => setRateDevice(Number(e.target.value) || 10)}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold uppercase">
              Regional Crisis & Self-Harm Support Helplines ({helplines.length})
            </Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setHelplines([...helplines, { region: "Region", label: "Support", contact: "" }])
              }
            >
              <Plus className="size-3.5" />
              Add Helpline
            </Button>
          </div>
          {helplines.map((h, idx) => (
            <div key={idx} className="grid gap-2 sm:grid-cols-10">
              <Input
                className="sm:col-span-3"
                placeholder="Country / Region"
                value={h.region}
                onChange={(e) =>
                  setHelplines(
                    helplines.map((item, i) =>
                      i === idx ? { ...item, region: e.target.value } : item,
                    ),
                  )
                }
              />
              <Input
                className="sm:col-span-3"
                placeholder="Service name"
                value={h.label}
                onChange={(e) =>
                  setHelplines(
                    helplines.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item,
                    ),
                  )
                }
              />
              <Input
                className="sm:col-span-3"
                placeholder="Phone / SMS / URL"
                value={h.contact}
                onChange={(e) =>
                  setHelplines(
                    helplines.map((item, i) =>
                      i === idx ? { ...item, contact: e.target.value } : item,
                    ),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setHelplines(helplines.filter((_, i) => i !== idx))}
              >
                <Trash2 className="size-3.5 text-muted-foreground" />
              </Button>
            </div>
          ))}
        </div>
      </form>

      {/* 2. Prompt Dice Library */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-2">
          <Dices className="size-4 text-brand-teal-deep" />
          <div>
            <h3 className="text-base font-extrabold">
              Global Prompt Dice Library ({prompts.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Curated conversation starters shown on onboarding and public link Prompt Dice buttons.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddPrompt} className="mt-4 flex flex-wrap gap-2">
          <Input
            className="min-w-60 flex-1"
            placeholder="Write a constructive conversation prompt..."
            value={newPromptText}
            onChange={(e) => setNewPromptText(e.target.value)}
          />
          <select
            value={newPromptCategory}
            onChange={(e) =>
              setNewPromptCategory(e.target.value as "general" | "creator" | "campus" | "workplace")
            }
            className="h-10 rounded-xl border border-input bg-background px-3 text-xs font-medium"
          >
            <option value="general">General</option>
            <option value="creator">Creator</option>
            <option value="campus">Campus & Clubs</option>
            <option value="workplace">Workplace & Org</option>
          </select>
          <Button type="submit" size="sm">
            <Plus className="size-3.5" />
            Add Prompt
          </Button>
        </form>

        <div className="mt-4 space-y-2">
          {prompts.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-[10px] uppercase">
                  {p.category}
                </Badge>
                <span className={p.active ? "font-medium" : "text-muted-foreground line-through"}>
                  {p.text}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={p.active}
                  onCheckedChange={async (v) => {
                    await manageAdminPromptsFn({ data: { kind: "toggle", id: p.id, active: v } });
                    await onRefresh();
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await manageAdminPromptsFn({ data: { kind: "delete", id: p.id } });
                    await onRefresh();
                  }}
                >
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Versioned Legal & Transparency Documents */}
      <form
        onSubmit={handleSaveLegal}
        className="space-y-4 rounded-2xl border border-border bg-card p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-brand-teal-deep" />
            <div>
              <h3 className="text-base font-extrabold">
                Versioned Legal & Transparency Pages (/anonymity, /privacy, /terms)
              </h3>
              <p className="text-xs text-muted-foreground">
                Publish updated policy sections and version numbers directly to public SSR pages.
              </p>
            </div>
          </div>
          <Button type="submit" size="sm" disabled={savingLegal}>
            <Save className="size-3.5" />
            {savingLegal ? "Publishing..." : `Publish /${selectedLegalSlug}`}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["anonymity", "privacy", "terms"] as const).map((slug) => (
            <button
              key={slug}
              type="button"
              onClick={() => selectLegalDoc(slug)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                selectedLegalSlug === slug
                  ? "bg-brand-teal text-[#071114]"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              /{slug} (v{legalDocs[slug].version})
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Document title</Label>
            <Input
              value={legalDraft.title}
              onChange={(e) => setLegalDraft({ ...legalDraft, title: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Version</Label>
            <Input
              value={legalDraft.version}
              onChange={(e) => setLegalDraft({ ...legalDraft, version: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Effective date</Label>
            <Input
              value={legalDraft.effective_date}
              onChange={(e) => setLegalDraft({ ...legalDraft, effective_date: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Subtitle / Summary</Label>
          <Input
            value={legalDraft.subtitle}
            onChange={(e) => setLegalDraft({ ...legalDraft, subtitle: e.target.value })}
          />
        </div>

        <div className="space-y-3">
          {legalDraft.sections.map((sec, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-border p-3.5">
              <div className="flex items-center gap-2">
                <Input
                  value={sec.heading}
                  onChange={(e) => updateLegalSection(idx, { heading: e.target.value })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setLegalDraft({
                      ...legalDraft,
                      sections: legalDraft.sections.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
              <Textarea
                rows={3}
                value={sec.body}
                onChange={(e) => updateLegalSection(idx, { body: e.target.value })}
              />
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setLegalDraft({
                ...legalDraft,
                sections: [
                  ...legalDraft.sections,
                  { heading: `${legalDraft.sections.length + 1}. New Section`, body: "" },
                ],
              })
            }
          >
            <Plus className="size-3.5" />
            Add Policy Section
          </Button>
        </div>
      </form>
    </div>
  );
}
