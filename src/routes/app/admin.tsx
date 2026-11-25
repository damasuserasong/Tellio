import { createFileRoute } from "@tanstack/react-router";
import { Check, PauseCircle, ShieldAlert, XCircle } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAdminQueueFn, resolveAdminReportFn } from "@/lib/tellio-api";

export const Route = createFileRoute("/app/admin")({
  head: () => ({
    meta: [{ title: "Platform Moderation Console — Tellio" }],
  }),
  component: PlatformAdminPage,
});

function PlatformAdminPage() {
  const [queue, setQueue] = React.useState<Awaited<ReturnType<typeof getAdminQueueFn>> | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);

  const loadQueue = React.useCallback(async () => {
    try {
      const q = await getAdminQueueFn();
      setQueue(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Access denied");
    }
  }, []);

  React.useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  if (error) {
    return (
      <div className="p-8">
        <p className="text-sm font-semibold text-destructive">{error}</p>
      </div>
    );
  }

  if (!queue) {
    return <div className="p-8 text-sm text-muted-foreground">Loading moderation queue...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="size-6 text-brand-teal-deep" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Platform Moderation Console</h1>
          <p className="text-xs text-muted-foreground">
            Review reported message snapshots, hide abusive messages, or pause flooded links —
            without exposing sender personal identifiers.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-4">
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
                  Link: /{r.linkSlug} ({r.linkStatus}) • {new Date(r.created_at).toLocaleString()}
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
                      await loadQueue();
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
                      await loadQueue();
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
                      await loadQueue();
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
  );
}
