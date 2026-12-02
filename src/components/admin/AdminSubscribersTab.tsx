import { Link } from "@tanstack/react-router";
import { Building2, Crown, ExternalLink, Search, ShieldCheck, Users } from "lucide-react";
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
import { adminUpdateAccountFn } from "@/lib/tellio-api";
import type {
  AdminAccountSummary,
  AdminOrganizationSummary,
  PlanPackageRecord,
} from "@/lib/tellio-cms-defaults";

type AccountFilter = "all" | "free" | "pro" | "business" | "custom" | "staff";

export function AdminSubscribersTab({
  accounts,
  organizations,
  plans,
  kpis,
  onRefresh,
}: {
  accounts: AdminAccountSummary[];
  organizations: AdminOrganizationSummary[];
  plans: PlanPackageRecord[];
  kpis: {
    totalAccounts: number;
    freeAccounts: number;
    proAccounts: number;
    businessAccounts: number;
    customPlanAccounts: number;
    totalOrganizations: number;
  };
  onRefresh: () => Promise<void>;
}) {
  const [filter, setFilter] = React.useState<AccountFilter>("all");
  const [accountQuery, setAccountQuery] = React.useState("");
  const [orgQuery, setOrgQuery] = React.useState("");
  const [editingAccount, setEditingAccount] = React.useState<AdminAccountSummary | null>(null);
  const [targetPlan, setTargetPlan] = React.useState("pro");
  const [auditNote, setAuditNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const filteredAccounts = React.useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (filter === "free" && acc.plan !== "free") return false;
      if (filter === "pro" && acc.plan !== "pro") return false;
      if (filter === "business" && acc.plan !== "business") return false;
      if (filter === "custom" && ["free", "pro", "business"].includes(acc.plan)) return false;
      if (filter === "staff" && !acc.roles.includes("admin") && !acc.roles.includes("moderator")) {
        return false;
      }
      if (!q) return true;
      return (
        acc.displayName.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        (acc.handle ?? "").toLowerCase().includes(q) ||
        acc.plan.toLowerCase().includes(q)
      );
    });
  }, [accounts, accountQuery, filter]);

  const filteredOrgs = React.useMemo(() => {
    const q = orgQuery.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter(
      (org) =>
        org.name.toLowerCase().includes(q) ||
        org.slug.toLowerCase().includes(q) ||
        org.ownerName.toLowerCase().includes(q) ||
        org.ownerEmail.toLowerCase().includes(q),
    );
  }, [organizations, orgQuery]);

  function openAccountEditor(acc: AdminAccountSummary) {
    setEditingAccount(acc);
    setTargetPlan(acc.plan);
    setAuditNote("");
  }

  async function handleAssignPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAccount) return;
    setSaving(true);
    try {
      await adminUpdateAccountFn({
        data: {
          targetUserId: editingAccount.userId,
          plan: targetPlan,
          note: auditNote.trim() || undefined,
        },
      });
      await onRefresh();
      setEditingAccount(null);
      toast.success(`Updated ${editingAccount.displayName} to "${targetPlan}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update account");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStaffRole(role: "admin" | "moderator") {
    if (!editingAccount) return;
    const hasRole = editingAccount.roles.includes(role);
    setSaving(true);
    try {
      await adminUpdateAccountFn({
        data: {
          targetUserId: editingAccount.userId,
          grantRole: hasRole ? null : role,
          revokeRole: hasRole ? role : null,
          note: auditNote.trim() || undefined,
        },
      });
      await onRefresh();
      setEditingAccount(null);
      toast.success(
        `${hasRole ? "Revoked" : "Granted"} ${role} role for ${editingAccount.displayName}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Role update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">All Registered Accounts</p>
          <p className="mt-1 text-2xl font-extrabold">{kpis.totalAccounts}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Personal (Free)</p>
          <p className="mt-1 text-2xl font-extrabold">{kpis.freeAccounts}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Pro Creators & Clubs</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-teal-deep">
            {kpis.proAccounts + kpis.customPlanAccounts}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Business Subscribers</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-teal-deep">
            {kpis.businessAccounts}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Registered Organizations</p>
          <p className="mt-1 text-2xl font-extrabold">{kpis.totalOrganizations}</p>
        </div>
      </div>

      {/* Section 1: Registered Accounts, Creators & Clubs */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-brand-teal-deep" />
            <div>
              <h3 className="text-base font-extrabold">
                Registered Accounts, Creators & Campus Clubs ({filteredAccounts.length})
              </h3>
              <p className="text-xs text-muted-foreground">
                View every registered owner account, subscription tier, billing source, and staff
                role. Zero respondent device hashes or IPs are ever exposed.
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search @handle, name, email..."
              className="pl-8 text-xs"
              value={accountQuery}
              onChange={(e) => setAccountQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {(
            [
              ["all", `All (${accounts.length})`],
              ["free", `Personal Free (${kpis.freeAccounts})`],
              ["pro", `Pro & Clubs (${kpis.proAccounts})`],
              ["business", `Business (${kpis.businessAccounts})`],
              ...(kpis.customPlanAccounts > 0
                ? ([["custom", `Custom Tiers (${kpis.customPlanAccounts})`]] as const)
                : []),
              ["staff", "Platform Staff"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                filter === key
                  ? "bg-brand-teal text-[#071114]"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground uppercase">
                <th className="py-2.5 pr-3">Account & Handle</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5">Package</th>
                <th className="px-3 py-2.5">Billing</th>
                <th className="px-3 py-2.5">Links / Orgs</th>
                <th className="px-3 py-2.5">Roles</th>
                <th className="px-3 py-2.5">Joined</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredAccounts.map((acc) => (
                <tr key={acc.userId} className="hover:bg-secondary/30">
                  <td className="py-3 pr-3">
                    <div className="font-bold text-foreground">{acc.displayName}</div>
                    <div className="font-ui text-[11px] text-muted-foreground">
                      {acc.handle ? `@${acc.handle}` : "Onboarding pending"}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-ui text-muted-foreground">{acc.email || "—"}</td>
                  <td className="px-3 py-3">
                    <Badge
                      className={
                        acc.plan === "free"
                          ? "bg-secondary text-secondary-foreground uppercase"
                          : "bg-brand-teal/15 text-brand-teal-deep uppercase"
                      }
                    >
                      {acc.plan}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {acc.subscriptionProvider
                      ? `${acc.subscriptionProvider} (${acc.subscriptionStatus ?? "active"})`
                      : "Default"}
                  </td>
                  <td className="px-3 py-3 font-ui">
                    {acc.personalLinkCount} links • {acc.organizationCount} orgs
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {acc.roles.map((r) => (
                        <Badge
                          key={r}
                          variant={r === "admin" ? "default" : "outline"}
                          className="text-[10px]"
                        >
                          {r}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-ui text-muted-foreground">
                    {new Date(acc.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openAccountEditor(acc)}
                    >
                      Manage
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredAccounts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    No accounts match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Registered Organizations & Business Workspaces */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="size-4 text-brand-teal-deep" />
            <div>
              <h3 className="text-base font-extrabold">
                Registered Organizations, Schools, Churches & Business Workspaces (
                {filteredOrgs.length})
              </h3>
              <p className="text-xs text-muted-foreground">
                Overview of active multi-member Business Suite workspaces, seat counts, and feedback
                volume (message contents remain private to workspace members).
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search workspace or owner..."
              className="pl-8 text-xs"
              value={orgQuery}
              onChange={(e) => setOrgQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground uppercase">
                <th className="py-2.5 pr-3">Organization</th>
                <th className="px-3 py-2.5">Workspace Owner</th>
                <th className="px-3 py-2.5">Plan</th>
                <th className="px-3 py-2.5">Team Seats</th>
                <th className="px-3 py-2.5">Dept Links</th>
                <th className="px-3 py-2.5">Threads</th>
                <th className="px-3 py-2.5">Created</th>
                <th className="py-2.5 pl-3 text-right">Public Portal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredOrgs.map((org) => (
                <tr key={org.id} className="hover:bg-secondary/30">
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block size-2.5 rounded-full"
                        style={{ backgroundColor: org.brandColor }}
                      />
                      <span className="font-bold">{org.name}</span>
                    </div>
                    <div className="font-ui text-[11px] text-muted-foreground">/{org.slug}</div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-medium">{org.ownerName}</div>
                    <div className="font-ui text-[11px] text-muted-foreground">
                      {org.ownerEmail}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge className="bg-brand-teal/15 text-brand-teal-deep uppercase">
                      {org.plan}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 font-ui">{org.memberCount}</td>
                  <td className="px-3 py-3 font-ui">{org.linkCount}</td>
                  <td className="px-3 py-3 font-ui">{org.threadCount}</td>
                  <td className="px-3 py-3 font-ui text-muted-foreground">
                    {new Date(org.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <Link
                      to="/$handle"
                      params={{ handle: org.slug }}
                      className="inline-flex items-center gap-1 font-semibold text-brand-teal-deep hover:underline"
                    >
                      <span>View</span>
                      <ExternalLink className="size-3" />
                    </Link>
                  </td>
                </tr>
              ))}
              {filteredOrgs.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    No Business workspaces registered yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Account Plan & Staff Role Dialog */}
      <Dialog open={Boolean(editingAccount)} onOpenChange={(o) => !o && setEditingAccount(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Account: {editingAccount?.displayName}</DialogTitle>
            <DialogDescription>
              Assign or comp a subscription package (e.g. campus club pilot grant) or update
              platform staff privileges. All actions are recorded in the Platform Audit Log.
            </DialogDescription>
          </DialogHeader>

          {editingAccount && (
            <div className="space-y-5">
              <form onSubmit={handleAssignPlan} className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5">
                    <Crown className="size-3.5 text-brand-teal-deep" />
                    <span>Assigned Subscription Package</span>
                  </Label>
                  <select
                    value={targetPlan}
                    onChange={(e) => setTargetPlan(e.target.value)}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Audit reason / grant note (optional)</Label>
                  <Input
                    placeholder="e.g. Ashesi Student Club 6-month Pro pilot"
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                  />
                </div>

                <Button type="submit" className="w-full" disabled={saving}>
                  {saving ? "Applying..." : "Save Package Assignment"}
                </Button>
              </form>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase">
                  <ShieldCheck className="size-3.5 text-brand-teal-deep" />
                  <span>Platform Staff Access</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void handleToggleStaffRole("moderator")}
                  >
                    {editingAccount.roles.includes("moderator")
                      ? "Revoke Moderator Role"
                      : "Grant Moderator Role"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void handleToggleStaffRole("admin")}
                  >
                    {editingAccount.roles.includes("admin")
                      ? "Revoke Platform Admin"
                      : "Grant Platform Admin"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
