import { Link, createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Inbox,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
  getOrganizationSuiteFn,
  manageOrganizationFn,
  postOwnerReplyFn,
  saveLinkFn,
  updateThreadControlsFn,
} from "@/lib/tellio-api";
import { downloadTextFile } from "@/lib/tellio-client-auth";
import { useRealtimeRefresh } from "@/lib/use-realtime-refresh";
import {
  normalizeSlug,
  pickRandomPrompt,
  type OrgRole,
  type StructuredFormField,
  type WorkflowStatus,
} from "@/lib/tellio-rules";

export const Route = createFileRoute("/app/org/$orgSlug")({
  head: ({ params }) => ({
    meta: [{ title: `${params.orgSlug} — Business Suite — Tellio` }],
  }),
  component: OrganizationSuitePage,
});

type OrgTab = "inbox" | "links" | "forms" | "analytics" | "team";

function OrganizationSuitePage() {
  const { orgSlug } = Route.useParams();
  const [suite, setSuite] = React.useState<Awaited<
    ReturnType<typeof getOrganizationSuiteFn>
  > | null>(null);
  const [tab, setTab] = React.useState<OrgTab>("inbox");
  const [statusFilter, setStatusFilter] = React.useState<"all" | WorkflowStatus>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");
  const [selectedThreadId, setSelectedThreadId] = React.useState<string | null>(null);
  const [replyBody, setReplyBody] = React.useState("");
  const [sendingReply, setSendingReply] = React.useState(false);

  // Department Link modal state
  const [newLinkOpen, setNewLinkOpen] = React.useState(false);
  const [deptTitle, setDeptTitle] = React.useState("");
  const [deptSlug, setDeptSlug] = React.useState("");
  const [deptFormId, setDeptFormId] = React.useState<string>("");
  const [qrModal, setQrModal] = React.useState<{
    title: string;
    url: string;
    svg: string;
    pngDataUrl: string;
  } | null>(null);

  // Category / Form / Escalation / Member form states
  const [catName, setCatName] = React.useState("");
  const [catKeywords, setCatKeywords] = React.useState("");
  const [formName, setFormName] = React.useState("");
  const [formRatingLabel, setFormRatingLabel] = React.useState("Overall satisfaction (1–5)");
  const [formChoiceLabel, setFormChoiceLabel] = React.useState("Department or topic");
  const [formChoiceOptions, setFormChoiceOptions] = React.useState("Service, Facilities, Staff");
  const [escName, setEscName] = React.useState("");
  const [escKeywords, setEscKeywords] = React.useState("");
  const [escEmails, setEscEmails] = React.useState("");
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteName, setInviteName] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<OrgRole>("responder");

  const refresh = React.useCallback(async () => {
    try {
      const data = await getOrganizationSuiteFn({ data: { orgSlug } });
      setSuite(data);
      if (data && !selectedThreadId && data.threads[0]) {
        setSelectedThreadId(data.threads[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load organization workspace");
    }
  }, [orgSlug, selectedThreadId]);

  useRealtimeRefresh(["messages", "threads"], () => {
    void refresh();
  });

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!suite) {
    return <div className="p-8 text-sm text-muted-foreground">Loading Business workspace...</div>;
  }

  const {
    organization,
    memberRole,
    links,
    categories,
    formTemplates,
    escalationRules,
    members,
    analytics,
    auditLogs,
  } = suite;
  const canRespond = memberRole === "admin" || memberRole === "responder";
  const isAdmin = memberRole === "admin";

  const filteredThreads = suite.threads.filter((t) => {
    if (statusFilter !== "all" && t.workflowStatus !== statusFilter) return false;
    if (categoryFilter !== "all" && t.categoryId !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.publicLabel.toLowerCase().includes(q) ||
      t.linkTitle.toLowerCase().includes(q) ||
      t.messages.some((m) => m.body.toLowerCase().includes(q))
    );
  });

  const activeThread =
    suite.threads.find((t) => t.id === selectedThreadId) ?? filteredThreads[0] ?? null;

  async function handleTeamReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || !replyBody.trim()) return;
    setSendingReply(true);
    try {
      await postOwnerReplyFn({
        data: {
          threadId: activeThread.id,
          body: replyBody,
        },
      });
      setReplyBody("");
      await refresh();
      toast.success("Team response sent");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send response");
    } finally {
      setSendingReply(false);
    }
  }

  async function handleExportCsv() {
    try {
      const res = await manageOrganizationFn({
        data: { kind: "export_csv", organizationId: organization.id },
      });
      if ("csv" in res && typeof res.csv === "string") {
        downloadTextFile(res.csv, `${organization.slug}-feedback-report.csv`);
        await refresh();
        toast.success("Exported audited CSV report (zero respondent identifiers)");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Workspace Header */}
      <div className="border-b border-border bg-card px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex size-11 items-center justify-center rounded-xl text-sm font-extrabold text-[#071114]"
              style={{ backgroundColor: organization.brand_color }}
            >
              <Building2 className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold">{organization.name}</h1>
                <Badge className="bg-primary text-[10px] text-primary-foreground uppercase">
                  {memberRole}
                </Badge>
              </div>
              <p className="font-ui text-xs text-muted-foreground">
                mitellio.com/{organization.slug} • Workplace anonymity enforced at DB level
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "inbox", label: "Team Inbox", icon: Inbox },
                { id: "links", label: "QR & Dept Links", icon: QrCode },
                { id: "forms", label: "Forms & Rules", icon: ClipboardList },
                { id: "analytics", label: "Analytics & Export", icon: BarChart3 },
                { id: "team", label: "Team & Audit Log", icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={
                    active
                      ? "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                      : "inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                  }
                >
                  <Icon className="size-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: TEAM INBOX */}
      {tab === "inbox" && (
        <div className="grid flex-1 md:grid-cols-12">
          <div className="border-r border-border bg-card md:col-span-5 lg:col-span-4">
            <div className="space-y-2.5 border-b border-border p-4">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Full-text search across feedback..."
                className="text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | WorkflowStatus)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="new">New</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="divide-y divide-border">
              {filteredThreads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedThreadId(t.id)}
                  className={
                    activeThread?.id === t.id
                      ? "w-full bg-accent/50 p-4 text-left"
                      : "w-full p-4 text-left hover:bg-secondary/40"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{t.publicLabel}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {t.workflowStatus.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-ui text-[11px] text-muted-foreground">
                    {t.linkTitle}
                    {t.categoryName ? ` • ${t.categoryName}` : ""}
                    {t.assigneeName ? ` • Assigned: ${t.assigneeName}` : ""}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                    {t.messages.at(-1)?.body ?? ""}
                  </p>
                </button>
              ))}
              {filteredThreads.length === 0 && (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No feedback threads match your filter.
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col md:col-span-7 lg:col-span-8">
            {!activeThread ? (
              <div className="flex flex-1 items-center justify-center p-12 text-sm text-muted-foreground">
                Select a feedback item to triage or reply.
              </div>
            ) : (
              <>
                {/* Triage Bar */}
                <div className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-5 py-3">
                  <div className="flex items-center gap-1.5">
                    <Label className="text-xs">Status:</Label>
                    <select
                      disabled={!canRespond}
                      value={activeThread.workflowStatus}
                      onChange={async (e) => {
                        await updateThreadControlsFn({
                          data: {
                            threadId: activeThread.id,
                            action: "triage",
                            workflowStatus: e.target.value as WorkflowStatus,
                          },
                        });
                        await refresh();
                      }}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs font-semibold"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Label className="text-xs">Category:</Label>
                    <select
                      disabled={!canRespond}
                      value={activeThread.categoryId ?? ""}
                      onChange={async (e) => {
                        await updateThreadControlsFn({
                          data: {
                            threadId: activeThread.id,
                            action: "triage",
                            categoryId: e.target.value || null,
                          },
                        });
                        await refresh();
                      }}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Label className="text-xs">Assignee:</Label>
                    <select
                      disabled={!canRespond}
                      value={activeThread.assignedTo ?? ""}
                      onChange={async (e) => {
                        await updateThreadControlsFn({
                          data: {
                            threadId: activeThread.id,
                            action: "triage",
                            assignedTo: e.target.value || null,
                          },
                        });
                        await refresh();
                      }}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name} ({m.role})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 space-y-4 overflow-y-auto p-5">
                  {activeThread.messages.map((m) => (
                    <div
                      key={m.id}
                      className={
                        m.senderType === "respondent"
                          ? "rounded-2xl border border-border bg-card p-4"
                          : "ml-8 rounded-2xl border border-brand-teal/40 bg-accent/45 p-4"
                      }
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">{m.senderLabel}</span>
                        <span className="font-ui text-[11px] text-muted-foreground">
                          {new Date(m.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {m.formResponse && Object.keys(m.formResponse).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {Object.entries(m.formResponse).map(([k, v]) => (
                            <Badge key={k} variant="secondary" className="font-ui text-[11px]">
                              {k.replace(/_/g, " ")}: {String(v)}
                              {typeof v === "number" ? "★" : ""}
                            </Badge>
                          ))}
                        </div>
                      )}
                      <p className="mt-2 text-sm leading-relaxed">{m.body}</p>
                    </div>
                  ))}
                </div>

                {canRespond && (
                  <form onSubmit={handleTeamReply} className="border-t border-border bg-card p-4">
                    <div className="flex gap-2">
                      <Textarea
                        rows={2}
                        placeholder="Reply anonymously as organization voice..."
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        required
                      />
                      <Button type="submit" disabled={sendingReply || !replyBody.trim()}>
                        <Send className="size-4" />
                        Reply
                      </Button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENT LINKS & QR */}
      {tab === "links" && (
        <div className="mx-auto w-full max-w-5xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold">Department, Branch & Event QR Links</h2>
              <p className="text-xs text-muted-foreground">
                Links belong to {organization.name} so staff changes never break printed QR posters.
              </p>
            </div>
            {isAdmin && (
              <Button type="button" size="sm" onClick={() => setNewLinkOpen(true)}>
                <Plus className="size-4" />
                New Department Link
              </Button>
            )}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {links.map((l) => {
              const url =
                typeof window !== "undefined"
                  ? `${window.location.origin}/${organization.slug}/${l.slug}`
                  : `https://mitellio.com/${organization.slug}/${l.slug}`;

              return (
                <div key={l.id} className="rounded-2xl border border-border bg-card p-5">
                  <h3 className="font-bold">{l.title}</h3>
                  <p className="font-ui text-xs text-muted-foreground">
                    /{organization.slug}/{l.slug}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">{l.prompt}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(url);
                        toast.success("Copied link");
                      }}
                    >
                      <Copy className="size-3.5" />
                      Copy URL
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        const qr = await generateQrFn({ data: { url } });
                        setQrModal({ title: l.title, url, ...qr });
                      }}
                    >
                      <QrCode className="size-3.5" />
                      Print QR Poster
                    </Button>
                    <Button asChild variant="ghost" size="sm">
                      <Link
                        to="/$handle/$slug"
                        params={{ handle: organization.slug, slug: l.slug }}
                      >
                        <ExternalLink className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FORMS, CATEGORIES & ESCALATIONS */}
      {tab === "forms" && (
        <div className="mx-auto grid w-full max-w-5xl gap-6 p-6 lg:grid-cols-3">
          {/* Categories */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-base font-bold">Auto-Suggested Categories</h2>
            <div className="mt-3 space-y-2">
              {categories.map((c) => (
                <div key={c.id} className="rounded-lg border border-border p-2.5 text-xs">
                  <div className="flex items-center gap-2 font-bold">
                    <span
                      className="inline-block size-2.5 rounded-full"
                      style={{ backgroundColor: c.color }}
                    />
                    {c.name}
                  </div>
                  <p className="mt-1 font-ui text-[11px] text-muted-foreground">
                    Keywords: {c.keywords.join(", ") || "none"}
                  </p>
                </div>
              ))}
            </div>

            {isAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await manageOrganizationFn({
                    data: {
                      kind: "add_category",
                      organizationId: organization.id,
                      name: catName,
                      color: "#00C7B7",
                      keywordsRaw: catKeywords,
                    },
                  });
                  setCatName("");
                  setCatKeywords("");
                  await refresh();
                  toast.success("Category added");
                }}
                className="mt-4 space-y-2.5 border-t border-border pt-4"
              >
                <Input
                  placeholder="Category name"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Auto-keywords (wifi, food...)"
                  value={catKeywords}
                  onChange={(e) => setCatKeywords(e.target.value)}
                />
                <Button type="submit" size="sm" className="w-full">
                  Add Category
                </Button>
              </form>
            )}
          </div>

          {/* Structured Forms */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-base font-bold">Structured Form Templates</h2>
            <div className="mt-3 space-y-2">
              {formTemplates.map((f) => (
                <div key={f.id} className="rounded-lg border border-border p-2.5 text-xs">
                  <p className="font-bold">{f.name}</p>
                  <p className="text-muted-foreground">{f.fields.length} structured fields</p>
                </div>
              ))}
            </div>

            {isAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fields: StructuredFormField[] = [
                    { id: "rating", label: formRatingLabel, type: "rating", required: true },
                    {
                      id: "topic",
                      label: formChoiceLabel,
                      type: "choice",
                      options: formChoiceOptions
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  ];
                  await manageOrganizationFn({
                    data: {
                      kind: "add_form",
                      organizationId: organization.id,
                      name: formName,
                      description: "Structured rating & topic selection",
                      fields,
                    },
                  });
                  setFormName("");
                  await refresh();
                  toast.success("Form template created");
                }}
                className="mt-4 space-y-2.5 border-t border-border pt-4"
              >
                <Input
                  placeholder="Form template name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                />
                <Input
                  placeholder="1–5 Rating label"
                  value={formRatingLabel}
                  onChange={(e) => setFormRatingLabel(e.target.value)}
                />
                <Input
                  placeholder="Choice options (comma-separated)"
                  value={formChoiceOptions}
                  onChange={(e) => setFormChoiceOptions(e.target.value)}
                />
                <Button type="submit" size="sm" className="w-full">
                  Create Form Template
                </Button>
              </form>
            )}
          </div>

          {/* Escalation Rules */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-1.5 text-base font-bold">
              <AlertTriangle className="size-4 text-amber-500" />
              Urgent Escalation Rules
            </h2>
            <div className="mt-3 space-y-2">
              {escalationRules.map((r) => (
                <div key={r.id} className="rounded-lg border border-border p-2.5 text-xs">
                  <p className="font-bold">{r.name}</p>
                  <p className="font-ui text-[11px] text-muted-foreground">
                    Triggers: {r.keywords.join(", ")}
                  </p>
                </div>
              ))}
            </div>

            {isAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await manageOrganizationFn({
                    data: {
                      kind: "add_escalation",
                      organizationId: organization.id,
                      name: escName,
                      keywordsRaw: escKeywords,
                      emailsRaw: escEmails,
                    },
                  });
                  setEscName("");
                  setEscKeywords("");
                  setEscEmails("");
                  await refresh();
                  toast.success("Escalation rule saved");
                }}
                className="mt-4 space-y-2.5 border-t border-border pt-4"
              >
                <Input
                  placeholder="Rule name (e.g. Safeguarding)"
                  value={escName}
                  onChange={(e) => setEscName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Urgent keywords (unsafe, threat...)"
                  value={escKeywords}
                  onChange={(e) => setEscKeywords(e.target.value)}
                  required
                />
                <Input
                  placeholder="Alert emails (comma-separated)"
                  value={escEmails}
                  onChange={(e) => setEscEmails(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" className="w-full">
                  Save Escalation Rule
                </Button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ANALYTICS & AUDITED CSV EXPORT */}
      {tab === "analytics" && (
        <div className="mx-auto w-full max-w-5xl space-y-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold">Workspace Analytics</h2>
              <p className="text-xs text-muted-foreground">
                Aggregated metrics across links and categories — zero respondent identifiers.
              </p>
            </div>
            {isAdmin && (
              <Button type="button" onClick={() => void handleExportCsv()}>
                <FileSpreadsheet className="size-4" />
                Export Audited CSV Report
              </Button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">Total Feedback Threads</p>
              <p className="mt-1 text-3xl font-extrabold">{analytics.totalThreads}</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">Resolution Rate</p>
              <p className="mt-1 text-3xl font-extrabold text-brand-teal-deep">
                {analytics.resolutionRate}%
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">Avg First Response</p>
              <p className="mt-1 text-3xl font-extrabold">{analytics.avgResponseMinutes}m</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">Average Rating</p>
              <p className="mt-1 text-3xl font-extrabold">
                {analytics.avgRating !== null ? `${analytics.avgRating}★` : "—"}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-5">
              <h3 className="mb-4 text-sm font-bold">Threads by Category</h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.categoryBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#00C7B7" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <h3 className="mb-4 text-sm font-bold">Volume by Department Link</h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.volumeByLink}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="threads" fill="#74E3D5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: TEAM MEMBERS & AUDIT LOG */}
      {tab === "team" && (
        <div className="mx-auto grid w-full max-w-5xl gap-6 p-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-brand-teal/35 bg-accent/35 p-4 text-xs">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="size-4 text-brand-teal-deep" />
                Workplace Anonymity Guarantee
              </div>
              <p className="mt-1 text-muted-foreground">
                Even workspace administrators have no query, screen, or CSV export capable of
                returning a sender's device token, IP address, or browser fingerprint.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-base font-bold">Workspace Members ({members.length})</h2>
              <div className="mt-3 space-y-2">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-border p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold">{m.name}</p>
                      <p className="font-ui text-muted-foreground">{m.email}</p>
                    </div>
                    <Badge variant="secondary" className="uppercase">
                      {m.role}
                    </Badge>
                  </div>
                ))}
              </div>

              {isAdmin && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await manageOrganizationFn({
                      data: {
                        kind: "add_member",
                        organizationId: organization.id,
                        email: inviteEmail,
                        name: inviteName,
                        role: inviteRole,
                      },
                    });
                    setInviteEmail("");
                    setInviteName("");
                    await refresh();
                    toast.success("Team member added");
                  }}
                  className="mt-4 space-y-2.5 border-t border-border pt-4"
                >
                  <p className="text-xs font-bold">Invite Member</p>
                  <Input
                    placeholder="Colleague name"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    required
                  />
                  <Input
                    type="email"
                    placeholder="colleague@org.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="responder">Responder (read, reply, triage)</option>
                    <option value="viewer">Viewer (read & analytics only)</option>
                    <option value="admin">Admin (full workspace & settings)</option>
                  </select>
                  <Button type="submit" size="sm" className="w-full">
                    Add to Workspace
                  </Button>
                </form>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-7">
            <h2 className="text-base font-bold">Compliance Audit Trail</h2>
            <p className="text-xs text-muted-foreground">
              Records administrative changes, team replies, triage updates, and CSV report exports.
            </p>
            <div className="mt-4 divide-y divide-border font-ui text-xs">
              {auditLogs.length === 0 ? (
                <p className="py-6 text-center text-muted-foreground">
                  Audit log visible to workspace admins.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-semibold text-foreground">{log.actor_label}</span>{" "}
                      <span className="text-brand-teal-deep">{log.action}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Department Link Modal */}
      <Dialog open={newLinkOpen} onOpenChange={setNewLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Department or Event Link</DialogTitle>
            <DialogDescription>
              Generate a dedicated link and QR code for a branch, classroom, counter, or event.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveLinkFn({
                data: {
                  organizationId: organization.id,
                  slug: deptSlug,
                  title: deptTitle,
                  prompt: pickRandomPrompt(),
                  type: "private_threads",
                  allowedIdentities: ["anonymous", "pseudonym", "named"],
                  access: "open",
                  feedVisibility: "owner_only",
                  keywordFiltersRaw: "",
                  autoPauseLimit: 200,
                  defaultContinuity: "continue",
                  responderVoice: `${organization.name} Team`,
                  formId: deptFormId || null,
                },
              });
              setNewLinkOpen(false);
              setDeptTitle("");
              setDeptSlug("");
              await refresh();
              toast.success("Department link created");
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Department / Event Title</Label>
              <Input
                value={deptTitle}
                onChange={(e) => {
                  setDeptTitle(e.target.value);
                  if (!deptSlug) setDeptSlug(normalizeSlug(e.target.value));
                }}
                placeholder="e.g. Library Help Desk"
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Slug</Label>
              <Input
                value={deptSlug}
                onChange={(e) => setDeptSlug(normalizeSlug(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Attach Structured Form (Optional)</Label>
              <select
                value={deptFormId}
                onChange={(e) => setDeptFormId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Plain text feedback only</option>
                {formTemplates.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" className="w-full">
              Create Department Link
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* QR Poster Dialog */}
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
                <img src={qrModal.pngDataUrl} alt="Department QR Code" className="size-56" />
              </div>
              <div className="flex justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadTextFile(qrModal.svg, `${organization.slug}-qr.svg`, "image/svg+xml")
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
                    a.download = `${organization.slug}-qr.png`;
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
