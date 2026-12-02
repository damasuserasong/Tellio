import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  CreditCard,
  FileText,
  History,
  PauseCircle,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  XCircle,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { AdminContentAndSafetyTab } from "@/components/admin/AdminContentAndSafetyTabs";
import { AdminPackagesTab } from "@/components/admin/AdminPackagesTab";
import { AdminSubscribersTab } from "@/components/admin/AdminSubscribersTab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getAdminControlPlaneFn,
  getAdminQueueFn,
  getViewerFn,
  resolveAdminReportFn,
} from "@/lib/tellio-api";

export const Route = createFileRoute("/app/admin")({
  head: () => ({
    meta: [{ title: "Platform CMS & Control Plane — Tellio" }],
  }),
  component: PlatformAdminPage,
});

type ControlTab = "packages" | "subscribers" | "content" | "moderation" | "audit";

function PlatformAdminPage() {
  const [isPlatformAdmin, setIsPlatformAdmin] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<ControlTab>("packages");
  const [queue, setQueue] = React.useState<Awaited<ReturnType<typeof getAdminQueueFn>> | null>(
    null,
  );
  const [cmsData, setCmsData] = React.useState<Awaited<
    ReturnType<typeof getAdminControlPlaneFn>
  > | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    try {
      const viewer = await getViewerFn();
      if (!viewer) {
        setError("Please sign in to access Tellio staff tools.");
        return;
      }
      const adminFlag = viewer.roles.includes("admin");
      const modFlag = viewer.roles.includes("moderator");
      if (!adminFlag && !modFlag) {
        setError("Forbidden: Platform Admin or Moderator privileges required.");
        return;
      }
      setIsPlatformAdmin(adminFlag);
      if (!adminFlag) {
        setActiveTab("moderation");
      }

      const [q, c] = await Promise.all([
        getAdminQueueFn(),
        adminFlag ? getAdminControlPlaneFn() : Promise.resolve(null),
      ]);
      setQueue(q);
      setCmsData(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Access denied");
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (error) {
    return (
      <div className="p-8">
        <p className="text-sm font-semibold text-destructive">{error}</p>
      </div>
    );
  }

  if (!queue) {
    return (
      <div className="p-8 text-sm text-muted-foreground">
        Loading Tellio Platform Control Plane...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-2xl bg-brand-teal/15 text-brand-teal-deep">
            <SlidersHorizontal className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight">
                {isPlatformAdmin ? "Platform Control Plane & CMS" : "Platform Moderation Console"}
              </h1>
              <Badge className="bg-brand-teal/15 text-[10px] font-bold text-brand-teal-deep uppercase">
                {isPlatformAdmin ? "Platform Admin" : "Moderator"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {isPlatformAdmin
                ? "Manage subscription packages & prices, subscriber & organization directory, site copy, legal docs, and safety — zero respondent unmasking."
                : "Review reported message snapshots, hide abusive messages, or pause flooded links without exposing sender identifiers."}
            </p>
          </div>
        </div>
      </div>

      {/* Control Plane Navigation Tabs (Admin gets all 5; Moderator sees Moderation) */}
      {isPlatformAdmin && (
        <div className="mt-6 flex flex-wrap gap-1.5 border-b border-border pb-3">
          {(
            [
              ["packages", "Packages & Pricing", CreditCard],
              [
                "subscribers",
                `Accounts, Clubs & Orgs (${cmsData?.kpis.totalAccounts ?? 0})`,
                Users,
              ],
              ["content", "Site Copy, Prompts & Legal", FileText],
              ["moderation", `Abuse Queue (${queue.stats.openReports})`, ShieldAlert],
              ["audit", "Platform Audit Log", History],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-brand-teal text-[#071114]"
                    : "bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-6">
        {isPlatformAdmin && cmsData && activeTab === "packages" && (
          <AdminPackagesTab plans={cmsData.plans} onRefresh={loadAll} />
        )}

        {isPlatformAdmin && cmsData && activeTab === "subscribers" && (
          <AdminSubscribersTab
            accounts={cmsData.accounts}
            organizations={cmsData.organizations}
            plans={cmsData.plans}
            kpis={cmsData.kpis}
            onRefresh={loadAll}
          />
        )}

        {isPlatformAdmin && cmsData && activeTab === "content" && (
          <AdminContentAndSafetyTab
            settings={cmsData.settings}
            prompts={cmsData.prompts}
            legalDocs={cmsData.legalDocs}
            onRefresh={loadAll}
          />
        )}

        {activeTab === "moderation" && (
          <div>
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Total Platform Messages</p>
                <p className="mt-1 text-2xl font-extrabold">{queue.stats.totalMessages}</p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Auto-Held / Hidden</p>
                <p className="mt-1 text-2xl font-extrabold">{queue.stats.autoHeldMessages}</p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Open Abuse Reports</p>
                <p className="mt-1 text-2xl font-extrabold text-brand-teal-deep">
                  {queue.stats.openReports}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Blocked Device Hashes</p>
                <p className="mt-1 text-2xl font-extrabold">{queue.stats.blockedIdentities}</p>
              </div>
            </div>

            <div className="mt-8 space-y-3">
              <h2 className="text-sm font-bold tracking-wider text-muted-foreground uppercase">
                Report Queue ({queue.reports.length})
              </h2>

              {queue.reports.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
                  No abuse reports waiting in the review queue.
                </div>
              ) : (
                queue.reports.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-border bg-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant={r.status === "open" ? "destructive" : "secondary"}>
                          {r.status}
                        </Badge>
                        <span className="text-sm font-bold">{r.reason}</span>
                      </div>
                      <span className="font-ui text-xs text-muted-foreground">
                        Link: /{r.linkSlug} ({r.linkStatus}) •{" "}
                        {new Date(r.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-3 rounded-xl bg-secondary/50 p-3 text-sm">
                      <p className="text-[11px] font-bold text-muted-foreground uppercase">
                        Preserved Message Snapshot
                      </p>
                      <p className="mt-1">{r.message_snapshot}</p>
                    </div>

                    {r.status === "open" && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={async () => {
                            await resolveAdminReportFn({
                              data: { reportId: r.id, status: "resolved", hideMessage: true },
                            });
                            await loadAll();
                            toast.success("Message hidden and report resolved");
                          }}
                        >
                          <Check className="size-3.5" />
                          Hide Message & Resolve
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={async () => {
                            await resolveAdminReportFn({
                              data: {
                                reportId: r.id,
                                status: "resolved",
                                hideMessage: true,
                                pauseLink: true,
                              },
                            });
                            await loadAll();
                            toast.success("Message hidden and link paused");
                          }}
                        >
                          <PauseCircle className="size-3.5" />
                          Hide & Pause Link
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            await resolveAdminReportFn({
                              data: { reportId: r.id, status: "dismissed" },
                            });
                            await loadAll();
                            toast.success("Report dismissed");
                          }}
                        >
                          <XCircle className="size-3.5" />
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {isPlatformAdmin && cmsData && activeTab === "audit" && (
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-base font-extrabold">
              Immutable Platform CMS & Subscriber Audit Trail ({cmsData.auditLogs.length})
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Every package price update, entitlement toggle, account plan grant, staff role change,
              and policy publication is logged with timestamp and actor identity.
            </p>

            <div className="mt-4 divide-y divide-border">
              {cmsData.auditLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {entry.section}
                      </Badge>
                      <span className="font-ui font-semibold text-brand-teal-deep">
                        {entry.action}
                      </span>
                      <span className="text-muted-foreground">by {entry.actor_label}</span>
                    </div>
                    <p className="font-medium text-foreground">{entry.summary}</p>
                  </div>
                  <span className="font-ui text-[11px] text-muted-foreground">
                    {new Date(entry.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
