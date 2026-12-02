import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Copy,
  Dices,
  Download,
  ExternalLink,
  Pause,
  Play,
  Plus,
  QrCode,
  Settings2,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  generateQrFn,
  getOwnerDashboardFn,
  getPublicCatalogFn,
  saveLinkFn,
  setLinkStatusFn,
} from "@/lib/tellio-api";
import { downloadTextFile } from "@/lib/tellio-client-auth";
import {
  DEFAULT_PLATFORM_PLANS,
  findEntitlementsForPlan,
  type PlanPackageRecord,
} from "@/lib/tellio-cms-defaults";
import {
  normalizeSlug,
  pickRandomPrompt,
  type AccessMode,
  type FeedVisibility,
  type IdentityMode,
  type LinkType,
} from "@/lib/tellio-rules";

export const Route = createFileRoute("/app/links")({
  head: () => ({
    meta: [{ title: "Links & QR Studio — Tellio" }],
  }),
  component: LinksStudioPage,
});

function LinksStudioPage() {
  const [dashboard, setDashboard] = React.useState<Awaited<
    ReturnType<typeof getOwnerDashboardFn>
  > | null>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | undefined>(undefined);
  const [title, setTitle] = React.useState("Send me a message");
  const [slug, setSlug] = React.useState("messages");
  const [prompt, setPrompt] = React.useState(() => pickRandomPrompt());
  const [type, setType] = React.useState<LinkType>("private_threads");
  const [access, setAccess] = React.useState<AccessMode>("open");
  const [feedVisibility, setFeedVisibility] = React.useState<FeedVisibility>("owner_only");
  const [allowedIdentities, setAllowedIdentities] = React.useState<IdentityMode[]>([
    "anonymous",
    "pseudonym",
    "named",
  ]);
  const [keywordsRaw, setKeywordsRaw] = React.useState("");
  const [autoPauseLimit, setAutoPauseLimit] = React.useState(60);
  const [saving, setSaving] = React.useState(false);

  const [catalogPlans, setCatalogPlans] =
    React.useState<PlanPackageRecord[]>(DEFAULT_PLATFORM_PLANS);
  const [cmsPrompts, setCmsPrompts] = React.useState<string[]>([]);
  const [qrModal, setQrModal] = React.useState<{
    title: string;
    url: string;
    svg: string;
    pngDataUrl: string;
  } | null>(null);

  const rollCmsPrompt = React.useCallback(
    (current?: string) => {
      if (cmsPrompts.length === 0) return pickRandomPrompt(current);
      const candidates = cmsPrompts.filter((p) => p !== current);
      const pool = candidates.length > 0 ? candidates : cmsPrompts;
      return pool[Math.floor(Math.random() * pool.length)] ?? pickRandomPrompt(current);
    },
    [cmsPrompts],
  );

  const refresh = React.useCallback(async () => {
    const [d, c] = await Promise.all([getOwnerDashboardFn(), getPublicCatalogFn()]);
    setDashboard(d);
    if (c.plans.length > 0) setCatalogPlans(c.plans);
    setCmsPrompts(c.prompts.map((p) => p.text));
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function openNewLinkEditor() {
    setEditingId(undefined);
    setTitle("Ask me anything");
    setSlug(`link-${Math.floor(100 + Math.random() * 900)}`);
    setPrompt(rollCmsPrompt());
    setType("private_threads");
    setAccess("open");
    setFeedVisibility("owner_only");
    setAllowedIdentities(["anonymous", "pseudonym", "named"]);
    setKeywordsRaw("");
    setAutoPauseLimit(60);
    setEditorOpen(true);
  }

  function openEditLink(l: NonNullable<typeof dashboard>["links"][number]) {
    setEditingId(l.id);
    setTitle(l.title);
    setSlug(l.slug);
    setPrompt(l.prompt);
    setType(l.type);
    setAccess(l.access);
    setFeedVisibility(l.feed_visibility);
    setAllowedIdentities(l.allowed_identities);
    setKeywordsRaw(l.keyword_filters.join(", "));
    setAutoPauseLimit(l.auto_pause_limit);
    setEditorOpen(true);
  }

  async function handleSaveLink(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveLinkFn({
        data: {
          linkId: editingId,
          slug,
          title,
          prompt,
          type,
          allowedIdentities,
          access,
          feedVisibility,
          keywordFiltersRaw: keywordsRaw,
          autoPauseLimit,
          defaultContinuity: "continue",
        },
      });
      setEditorOpen(false);
      await refresh();
      toast.success(editingId ? "Link updated" : "New link created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save link");
    } finally {
      setSaving(false);
    }
  }

  async function handleShowQr(linkTitle: string, linkSlug: string) {
    if (!dashboard?.viewer.profile.handle) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://mitellio.com";
    const url = `${origin}/${dashboard.viewer.profile.handle}/${linkSlug}`;
    const qr = await generateQrFn({ data: { url, darkColor: "#071114" } });
    setQrModal({ title: linkTitle, url, ...qr });
  }

  if (!dashboard) {
    return <div className="p-8 text-sm text-muted-foreground">Loading links...</div>;
  }

  const plan = dashboard.viewer.profile.plan || "free";
  const caps = findEntitlementsForPlan(catalogPlans, plan);
  const handle = dashboard.viewer.profile.handle || "owner";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Links & QR Studio</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure private thread links, curated Q&A feeds, moderation filters, and QR posters (
            {dashboard.links.length}/{caps.maxPersonalLinks} links used on {plan}).
          </p>
        </div>
        <Button type="button" onClick={openNewLinkEditor}>
          <Plus className="size-4" />
          New Link
        </Button>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {dashboard.links.map((l) => {
          const fullUrl =
            typeof window !== "undefined"
              ? `${window.location.origin}/${handle}/${l.slug}`
              : `https://mitellio.com/${handle}/${l.slug}`;

          return (
            <div
              key={l.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold">{l.title}</h2>
                      <Badge variant={l.status === "active" ? "default" : "secondary"}>
                        {l.status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-ui text-xs text-muted-foreground">
                      /{handle}/{l.slug} •{" "}
                      {l.type === "group_feed"
                        ? `Group Feed (${l.feed_visibility})`
                        : `Private Threads (${l.access})`}
                    </p>
                  </div>
                </div>

                {l.prompt && (
                  <p className="mt-3 rounded-xl bg-secondary/45 p-3 text-xs text-muted-foreground">
                    “{l.prompt}”
                  </p>
                )}

                <div className="mt-4 flex gap-4 font-ui text-xs text-muted-foreground">
                  <span>
                    <strong className="text-foreground">{l.threadCount}</strong> threads
                  </span>
                  <span>
                    <strong className="text-foreground">{l.totalMessages}</strong> messages
                  </span>
                  <span>
                    <strong className="text-brand-teal-deep">{l.unreadCount}</strong> unread
                  </span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(fullUrl);
                    toast.success("Sender URL copied!");
                  }}
                >
                  <Copy className="size-3.5" />
                  Copy URL
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleShowQr(l.title, l.slug)}
                >
                  <QrCode className="size-3.5" />
                  QR Code
                </Button>

                <Button type="button" variant="outline" size="sm" onClick={() => openEditLink(l)}>
                  <Settings2 className="size-3.5" />
                  Configure
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    const next = l.status === "active" ? "paused" : "active";
                    await setLinkStatusFn({ data: { linkId: l.id, status: next } });
                    await refresh();
                    toast.success(`Link ${next}`);
                  }}
                >
                  {l.status === "active" ? (
                    <>
                      <Pause className="size-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="size-3.5" /> Resume
                    </>
                  )}
                </Button>

                <Button asChild variant="ghost" size="sm" className="ml-auto">
                  <Link to="/$handle/$slug" params={{ handle, slug: l.slug }}>
                    <ExternalLink className="size-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Modal */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Configure Link" : "Create New Tellio Link"}</DialogTitle>
            <DialogDescription>
              Control conversation format, allowed sender identities, approval mode, and keyword
              moderation.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveLink} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Slug</Label>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(normalizeSlug(e.target.value))}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Prompt shown to respondents</Label>
                <button
                  type="button"
                  onClick={() => setPrompt((cur) => rollCmsPrompt(cur))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-teal-deep"
                >
                  <Dices className="size-3.5" /> Roll dice
                </button>
              </div>
              <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Mode</Label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as LinkType)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="private_threads">Private 1-on-1 Threads</option>
                  <option value="group_feed">Group-Style Q&A Feed</option>
                </select>
              </div>

              {type === "private_threads" ? (
                <div className="space-y-1.5">
                  <Label>Access Rule {!caps.allowsApprovalAndNamedModes && "(Pro)"}</Label>
                  <select
                    value={access}
                    disabled={!caps.allowsApprovalAndNamedModes}
                    onChange={(e) => setAccess(e.target.value as AccessMode)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
                  >
                    <option value="open">Open (Immediate)</option>
                    <option value="approval_first">Approval-First</option>
                    <option value="named_only">Named-Only (No Anonymous)</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Feed Visibility {!caps.allowsCuratedFeed && "(Pro)"}</Label>
                  <select
                    value={feedVisibility}
                    disabled={!caps.allowsCuratedFeed}
                    onChange={(e) => setFeedVisibility(e.target.value as FeedVisibility)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
                  >
                    <option value="owner_only">Owner-Only</option>
                    <option value="curated">Owner-Curated Public Q&A</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Allowed Sender Identities</Label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "anonymous", label: "Anonymous" },
                    { id: "pseudonym", label: "Chosen Name" },
                    { id: "named", label: "Real Name" },
                  ] as const
                ).map((item) => {
                  const active = allowedIdentities.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setAllowedIdentities((prev) =>
                          prev.includes(item.id)
                            ? prev.length > 1
                              ? prev.filter((m) => m !== item.id)
                              : prev
                            : [...prev, item.id],
                        )
                      }
                      className={
                        active
                          ? "rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"
                          : "rounded-full border border-border px-3 py-1 text-xs font-medium"
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Keyword Hold Filters (comma-separated)</Label>
                <Input
                  value={keywordsRaw}
                  onChange={(e) => setKeywordsRaw(e.target.value)}
                  placeholder="spam, promo, slur..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Auto-Pause / Hr</Label>
                <Input
                  type="number"
                  min={5}
                  max={5000}
                  value={autoPauseLimit}
                  onChange={(e) => setAutoPauseLimit(Number(e.target.value))}
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Create Link"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* QR Code Modal */}
      <Dialog open={Boolean(qrModal)} onOpenChange={(o) => !o && setQrModal(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>{qrModal?.title}</DialogTitle>
            <DialogDescription className="truncate font-ui text-xs">
              {qrModal?.url}
            </DialogDescription>
          </DialogHeader>

          {qrModal && (
            <div className="space-y-4">
              <div className="mx-auto flex justify-center rounded-2xl border border-border bg-white p-4">
                <img src={qrModal.pngDataUrl} alt="Tellio Link QR Code" className="size-56" />
              </div>

              <div className="flex justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadTextFile(qrModal.svg, "tellio-link-qr.svg", "image/svg+xml")
                  }
                >
                  Download SVG
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const a = document.createElement("a");
                    a.href = qrModal.pngDataUrl;
                    a.download = "tellio-link-qr.png";
                    a.click();
                  }}
                >
                  <Download className="size-3.5" />
                  Download PNG
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
