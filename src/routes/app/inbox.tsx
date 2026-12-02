import { createFileRoute } from "@tanstack/react-router";
import {
  Ban,
  Check,
  CheckCircle2,
  Download,
  Flag,
  Globe,
  MessageSquare,
  Pencil,
  Pin,
  Reply,
  Search,
  Send,
  Share2,
  Users,
  X,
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
  getOwnerDashboardFn,
  getPublicCatalogFn,
  markThreadReadFn,
  postOwnerReplyFn,
  submitReportFn,
  updateMessageControlsFn,
  updateThreadControlsFn,
} from "@/lib/tellio-api";
import { downloadSvgAsPng, downloadTextFile } from "@/lib/tellio-client-auth";
import {
  DEFAULT_PLATFORM_PLANS,
  findEntitlementsForPlan,
  type PlanPackageRecord,
} from "@/lib/tellio-cms-defaults";
import { useRealtimeRefresh } from "@/lib/use-realtime-refresh";
import { buildReplyShareCardSvg } from "@/lib/tellio-rules";

export const Route = createFileRoute("/app/inbox")({
  head: () => ({
    meta: [{ title: "Owner Inbox — Tellio" }],
  }),
  component: OwnerInboxPage,
});

type InboxFilter = "all" | "unread" | "pending" | "feeds" | "pinned";

function OwnerInboxPage() {
  const [dashboard, setDashboard] = React.useState<Awaited<
    ReturnType<typeof getOwnerDashboardFn>
  > | null>(null);
  const [filter, setFilter] = React.useState<InboxFilter>("all");
  const [search, setSearch] = React.useState("");
  const [selectedThreadId, setSelectedThreadId] = React.useState<string | null>(null);
  const [replyBody, setReplyBody] = React.useState("");
  const [replyToId, setReplyToId] = React.useState<string | null>(null);
  const [publishInFeed, setPublishInFeed] = React.useState(true);
  const [sending, setSending] = React.useState(false);

  const [renamingLabel, setRenamingLabel] = React.useState(false);
  const [ownerLabelDraft, setOwnerLabelDraft] = React.useState("");

  const [shareCardOpen, setShareCardOpen] = React.useState(false);
  const [shareCardSvg, setShareCardSvg] = React.useState("");
  const [catalogPlans, setCatalogPlans] =
    React.useState<PlanPackageRecord[]>(DEFAULT_PLATFORM_PLANS);

  const [reportTargetMsgId, setReportTargetMsgId] = React.useState<string | null>(null);
  const [reportReason, setReportReason] = React.useState("Harassment or abusive language");

  React.useEffect(() => {
    void getPublicCatalogFn().then((c) => {
      if (c.plans.length > 0) setCatalogPlans(c.plans);
    });
  }, []);

  const refresh = React.useCallback(async () => {
    try {
      const d = await getOwnerDashboardFn();
      setDashboard(d);
      if (!selectedThreadId && d.threads[0]) {
        setSelectedThreadId(d.threads[0].id);
      }
    } catch {
      // Handled by parent auth check
    }
  }, [selectedThreadId]);

  const realtimeLive = useRealtimeRefresh(["messages", "threads"], () => void refresh());

  React.useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), realtimeLive ? 30000 : 8000);
    return () => clearInterval(timer);
  }, [refresh, realtimeLive]);

  const filteredThreads = React.useMemo(() => {
    if (!dashboard) return [];
    const q = search.trim().toLowerCase();
    return dashboard.threads.filter((t) => {
      if (filter === "unread" && t.ownerUnread === 0) return false;
      if (filter === "pending" && t.state !== "pending") return false;
      if (filter === "feeds" && t.type !== "feed") return false;
      if (filter === "pinned" && !t.pinned) return false;
      if (!q) return true;
      return (
        t.publicLabel.toLowerCase().includes(q) ||
        (t.ownerLabel ?? "").toLowerCase().includes(q) ||
        t.previewBody.toLowerCase().includes(q) ||
        t.messages.some((m) => m.body.toLowerCase().includes(q))
      );
    });
  }, [dashboard, filter, search]);

  const activeThread = React.useMemo(
    () => dashboard?.threads.find((t) => t.id === selectedThreadId) ?? filteredThreads[0] ?? null,
    [dashboard, selectedThreadId, filteredThreads],
  );

  React.useEffect(() => {
    if (activeThread && activeThread.ownerUnread > 0) {
      void markThreadReadFn({ data: { threadId: activeThread.id } }).then(() => refresh());
    }
  }, [activeThread, refresh]);

  async function handleSendOwnerReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || !replyBody.trim()) return;
    setSending(true);
    try {
      await postOwnerReplyFn({
        data: {
          threadId: activeThread.id,
          body: replyBody,
          replyToId,
          publishInFeed: activeThread.type === "feed" ? publishInFeed : false,
        },
      });
      setReplyBody("");
      setReplyToId(null);
      await refresh();
      toast.success("Reply sent");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send reply");
    } finally {
      setSending(false);
    }
  }

  function openShareCardForMessage(msgId: string) {
    if (!dashboard || !activeThread) return;
    const msg = activeThread.messages.find((m) => m.id === msgId);
    if (!msg) return;
    const reply = activeThread.messages.find((r) => r.replyToId === msg.id);
    const plan = dashboard.viewer.profile.plan || "free";
    const caps = findEntitlementsForPlan(catalogPlans, plan);
    const svg = buildReplyShareCardSvg({
      ownerName: dashboard.viewer.profile.display_name,
      handle: dashboard.viewer.profile.handle || "tellio",
      senderLabel: msg.senderLabel,
      questionBody: msg.body,
      replyBody: reply?.body,
      brandColor: dashboard.viewer.profile.theme_color || "#00C7B7",
      watermarked: caps.watermarkedShareCards,
    });
    setShareCardSvg(svg);
    setShareCardOpen(true);
  }

  if (!dashboard) {
    return <div className="p-8 text-sm text-muted-foreground">Loading inbox...</div>;
  }

  return (
    <div className="grid h-[calc(100vh-4rem)] md:h-screen md:grid-cols-12">
      {/* Left Thread List */}
      <div className="flex flex-col border-r border-border bg-card md:col-span-5 lg:col-span-4">
        <div className="space-y-3 border-b border-border p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-extrabold">Inbox</h1>
            {dashboard.totalUnread > 0 && (
              <Badge className="bg-primary text-primary-foreground">
                {dashboard.totalUnread} unread
              </Badge>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search messages or aliases..."
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "unread", label: "Unread" },
                { id: "pending", label: "Pending" },
                { id: "feeds", label: "Feeds" },
                { id: "pinned", label: "Pinned" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={
                  filter === tab.id
                    ? "rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground"
                    : "rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 divide-y divide-border overflow-y-auto">
          {filteredThreads.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No conversations match this filter yet.
            </div>
          ) : (
            filteredThreads.map((t) => {
              const selected = activeThread?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedThreadId(t.id);
                    setRenamingLabel(false);
                    setReplyToId(null);
                  }}
                  className={
                    selected
                      ? "w-full bg-accent/55 p-4 text-left transition-colors"
                      : "w-full p-4 text-left transition-colors hover:bg-secondary/45"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {t.type === "feed" ? (
                        <Users className="size-3.5 shrink-0 text-brand-teal-deep" />
                      ) : (
                        <MessageSquare className="size-3.5 shrink-0 text-brand-teal-deep" />
                      )}
                      <span className="truncate text-sm font-bold">
                        {t.ownerLabel ? `${t.ownerLabel} (${t.publicLabel})` : t.publicLabel}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {t.pinned && <Pin className="size-3 text-brand-teal-deep" />}
                      {t.ownerUnread > 0 && (
                        <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-extrabold text-primary-foreground">
                          {t.ownerUnread}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-0.5 font-ui text-[11px] text-muted-foreground">
                    /{t.linkSlug} • {t.state}
                    {t.flaggedCount > 0 ? ` • ${t.flaggedCount} held for review` : ""}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                    {t.previewBody}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Active Thread */}
      <div className="flex flex-col md:col-span-7 lg:col-span-8">
        {!activeThread ? (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
            Select a thread on the left or share your link to receive your first message.
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-5 py-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-extrabold">
                    {activeThread.ownerLabel || activeThread.publicLabel}
                  </h2>
                  {activeThread.ownerLabel && (
                    <Badge variant="outline" className="text-[10px]">
                      Private label • Sender sees "{activeThread.publicLabel}"
                    </Badge>
                  )}
                  <Badge variant="secondary" className="text-[10px]">
                    {activeThread.type === "feed" ? "Group Feed" : activeThread.state}
                  </Badge>
                </div>

                {renamingLabel ? (
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      value={ownerLabelDraft}
                      onChange={(e) => setOwnerLabelDraft(e.target.value)}
                      placeholder="Private note label (respondent never sees this)"
                      className="h-7 w-64 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        await updateThreadControlsFn({
                          data: {
                            threadId: activeThread.id,
                            action: "rename",
                            ownerLabel: ownerLabelDraft,
                          },
                        });
                        setRenamingLabel(false);
                        await refresh();
                        toast.success("Updated private label");
                      }}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRenamingLabel(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <p className="font-ui text-xs text-muted-foreground">
                    Link: /{activeThread.linkSlug}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeThread.state === "pending" && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        await updateThreadControlsFn({
                          data: { threadId: activeThread.id, action: "accept" },
                        });
                        await refresh();
                        toast.success("Thread accepted");
                      }}
                    >
                      <Check className="size-3.5" />
                      Accept
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await updateThreadControlsFn({
                          data: { threadId: activeThread.id, action: "decline" },
                        });
                        await refresh();
                        toast.success("Thread declined");
                      }}
                    >
                      <X className="size-3.5" />
                      Decline
                    </Button>
                  </>
                )}

                {activeThread.type === "private" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOwnerLabelDraft(activeThread.ownerLabel ?? "");
                      setRenamingLabel(true);
                    }}
                  >
                    <Pencil className="size-3.5" />
                    Private Label
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await updateThreadControlsFn({
                      data: {
                        threadId: activeThread.id,
                        action: activeThread.pinned ? "unpin" : "pin",
                      },
                    });
                    await refresh();
                  }}
                >
                  <Pin className="size-3.5" />
                  {activeThread.pinned ? "Unpin" : "Pin"}
                </Button>

                {activeThread.type === "private" && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await updateThreadControlsFn({
                          data: {
                            threadId: activeThread.id,
                            action: activeThread.state === "closed" ? "reopen" : "close",
                          },
                        });
                        await refresh();
                      }}
                    >
                      {activeThread.state === "closed" ? "Reopen" : "Close"}
                    </Button>
                    <Button
                      type="button"
                      variant={activeThread.senderBlocked ? "secondary" : "destructive"}
                      size="sm"
                      onClick={async () => {
                        await updateThreadControlsFn({
                          data: {
                            threadId: activeThread.id,
                            action: activeThread.senderBlocked ? "unblock_sender" : "block_sender",
                          },
                        });
                        await refresh();
                        toast.success(
                          activeThread.senderBlocked
                            ? "Sender unblocked"
                            : "Sender blocked on this link",
                        );
                      }}
                    >
                      <Ban className="size-3.5" />
                      {activeThread.senderBlocked ? "Unblock" : "Block"}
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Messages Stream */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {activeThread.messages.map((m) => {
                const isRespondent = m.senderType === "respondent";
                const quoted = m.replyToId
                  ? activeThread.messages.find((q) => q.id === m.replyToId)
                  : undefined;

                return (
                  <div
                    key={m.id}
                    className={
                      isRespondent
                        ? "rounded-2xl border border-border bg-card p-4 shadow-2xs"
                        : "ml-8 rounded-2xl border border-brand-teal/40 bg-accent/45 p-4"
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{m.senderLabel}</span>
                        {m.state === "pending_review" && (
                          <Badge variant="destructive" className="text-[10px]">
                            Held by Keyword Filter
                          </Badge>
                        )}
                        {m.state === "published" && (
                          <Badge className="bg-primary text-[10px] text-primary-foreground">
                            Published to Feed
                          </Badge>
                        )}
                        {m.answered && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-teal-deep">
                            <CheckCircle2 className="size-3" /> Answered
                          </span>
                        )}
                      </div>
                      <span className="font-ui text-[11px] text-muted-foreground">
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {quoted && (
                      <div className="mt-2 rounded-lg border-l-2 border-brand-teal bg-background/70 px-3 py-1.5 text-xs text-muted-foreground">
                        Replying to <strong>{quoted.senderLabel}</strong>: “
                        {quoted.body.slice(0, 100)}”
                      </div>
                    )}

                    <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{m.body}</p>

                    {isRespondent && !m.deleted && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setReplyToId(m.id)}
                          className="inline-flex items-center gap-1 font-semibold text-brand-teal-deep hover:underline"
                        >
                          <Reply className="size-3.5" />
                          Quote-Reply
                        </button>

                        {activeThread.type === "feed" && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateMessageControlsFn({
                                data: {
                                  messageId: m.id,
                                  action: m.state === "published" ? "unpublish" : "publish",
                                },
                              });
                              await refresh();
                              toast.success(
                                m.state === "published"
                                  ? "Removed from public feed"
                                  : "Published to curated feed",
                              );
                            }}
                            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                          >
                            <Globe className="size-3.5" />
                            {m.state === "published" ? "Unpublish" : "Publish"}
                          </button>
                        )}

                        {m.state === "pending_review" && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateMessageControlsFn({
                                data: { messageId: m.id, action: "approve" },
                              });
                              await refresh();
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-brand-teal-deep hover:underline"
                          >
                            <Check className="size-3.5" />
                            Approve
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openShareCardForMessage(m.id)}
                          className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                        >
                          <Share2 className="size-3.5" />
                          Share Card
                        </button>

                        <button
                          type="button"
                          onClick={() => setReportTargetMsgId(m.id)}
                          className="ml-auto inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-destructive"
                        >
                          <Flag className="size-3" />
                          Report
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Reply Composer */}
            <form
              onSubmit={handleSendOwnerReply}
              className="space-y-3 border-t border-border bg-card p-4"
            >
              {replyToId && (
                <div className="flex items-center justify-between rounded-lg bg-accent/60 px-3 py-1.5 text-xs">
                  <span>Quote-replying to selected message</span>
                  <button
                    type="button"
                    onClick={() => setReplyToId(null)}
                    className="font-semibold hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}

              <Textarea
                rows={2}
                placeholder={
                  activeThread.type === "feed"
                    ? "Write a reply to post in this feed..."
                    : `Reply privately to ${activeThread.publicLabel}...`
                }
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                required
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                {activeThread.type === "feed" ? (
                  <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={publishInFeed}
                      onChange={(e) => setPublishInFeed(e.target.checked)}
                      className="accent-brand-teal"
                    />
                    Also publish question & reply to public curated feed
                  </label>
                ) : (
                  <span className="font-ui text-xs text-muted-foreground">
                    Respondent reads replies via their private thread pass
                  </span>
                )}

                <Button type="submit" disabled={sending || !replyBody.trim()}>
                  <Send className="size-4" />
                  {sending ? "Sending..." : "Send Reply"}
                </Button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Share Card Studio Dialog */}
      <Dialog open={shareCardOpen} onOpenChange={setShareCardOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Shareable Reply Card</DialogTitle>
            <DialogDescription>
              Export a clean Tellio story/social image card. Free accounts include a Tellio
              watermark; Pro & Business accounts export with custom branding.
            </DialogDescription>
          </DialogHeader>

          <div
            className="overflow-hidden rounded-2xl border border-border bg-surface-dark [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: shareCardSvg }}
          />

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                downloadTextFile(shareCardSvg, "tellio-reply-card.svg", "image/svg+xml")
              }
            >
              Download SVG
            </Button>
            <Button
              type="button"
              onClick={() => void downloadSvgAsPng(shareCardSvg, "tellio-reply-card.png")}
            >
              <Download className="size-4" />
              Download PNG
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Report Modal */}
      <Dialog
        open={Boolean(reportTargetMsgId)}
        onOpenChange={(open) => !open && setReportTargetMsgId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report Abusive Message</DialogTitle>
            <DialogDescription>
              A snapshot of this message will be sent to Tellio's moderation review queue.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="repReason">Reason</Label>
            <Input
              id="repReason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
            />
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              onClick={async () => {
                if (!reportTargetMsgId) return;
                await submitReportFn({
                  data: { messageId: reportTargetMsgId, reason: reportReason },
                });
                setReportTargetMsgId(null);
                toast.success("Report submitted to moderation queue");
              }}
            >
              Submit Report
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
