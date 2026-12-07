import { Link, Outlet, createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Building2,
  ExternalLink,
  Inbox,
  Link2,
  LogOut,
  Moon,
  Plus,
  Settings,
  ShieldAlert,
  Sun,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { useThemeAndPwa } from "@/components/pwa/ThemeAndPwaProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createOrganizationFn, getViewerFn } from "@/lib/tellio-api";
import {
  clearAllClientSessions,
  extractAuthCallbackErrorFromUrl,
  waitForPendingSupabaseUrlAuth,
} from "@/lib/tellio-client-auth";
import { normalizeSlug } from "@/lib/tellio-rules";

export const Route = createFileRoute("/app")({
  component: AppWorkspaceLayout,
});

function AppWorkspaceLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useThemeAndPwa();

  const [viewer, setViewer] = React.useState<Awaited<ReturnType<typeof getViewerFn>>>(null);
  const [loading, setLoading] = React.useState(true);
  const [orgModalOpen, setOrgModalOpen] = React.useState(false);
  const [orgName, setOrgName] = React.useState("");
  const [orgSlug, setOrgSlug] = React.useState("");
  const [orgWelcome, setOrgWelcome] = React.useState(
    "Share candid feedback with our team. Anonymous submissions never record personal identifiers.",
  );
  const [creatingOrg, setCreatingOrg] = React.useState(false);

  const loadViewer = React.useCallback(async () => {
    try {
      const callbackErr = extractAuthCallbackErrorFromUrl();
      if (callbackErr) {
        toast.error(callbackErr);
      }
      await waitForPendingSupabaseUrlAuth();
      const v = await getViewerFn();
      if (!v) {
        await navigate({ to: "/auth" });
        return;
      }
      if (!v.profile.handle) {
        await navigate({ to: "/onboarding" });
        return;
      }
      setViewer(v);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  React.useEffect(() => {
    void loadViewer();
  }, [loadViewer, location.pathname]);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setCreatingOrg(true);
    try {
      const created = await createOrganizationFn({
        data: {
          name: orgName,
          slug: orgSlug,
          brandColor: "#00C7B7",
          welcomeMessage: orgWelcome,
        },
      });
      setOrgModalOpen(false);
      setOrgName("");
      setOrgSlug("");
      await loadViewer();
      toast.success(`Created workspace "${created.name}"`);
      await navigate({ to: "/app/org/$orgSlug", params: { orgSlug: created.slug } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create workspace");
    } finally {
      setCreatingOrg(false);
    }
  }

  if (loading || !viewer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <TellioLogo size="md" />
          <p className="mt-3 text-xs text-muted-foreground">Loading your Tellio workspace...</p>
        </div>
      </div>
    );
  }

  const isPlatformAdmin = viewer.roles.includes("admin");
  const isStaff = isPlatformAdmin || viewer.roles.includes("moderator");

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-surface-dark-border bg-surface-dark text-surface-dark-foreground md:w-64 md:border-r md:border-b-0">
        <div className="flex h-16 items-center justify-between border-b border-surface-dark-border px-4">
          <Link to="/">
            <TellioLogo tone="dark" size="sm" />
          </Link>
          <Badge className="bg-brand-teal/15 text-[10px] font-bold text-brand-aqua uppercase">
            {viewer.profile.plan}
          </Badge>
        </div>

        <nav className="flex flex-wrap gap-1 p-3 md:flex-1 md:flex-col">
          <Link
            to="/app/inbox"
            className={
              location.pathname === "/app/inbox"
                ? "flex items-center gap-2.5 rounded-xl bg-brand-teal px-3 py-2 text-sm font-bold text-[#071114]"
                : "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-surface-dark-muted hover:bg-surface-dark-elevated hover:text-surface-dark-foreground"
            }
          >
            <Inbox className="size-4" />
            <span>Inbox & Feeds</span>
          </Link>

          <Link
            to="/app/links"
            className={
              location.pathname === "/app/links"
                ? "flex items-center gap-2.5 rounded-xl bg-brand-teal px-3 py-2 text-sm font-bold text-[#071114]"
                : "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-surface-dark-muted hover:bg-surface-dark-elevated hover:text-surface-dark-foreground"
            }
          >
            <Link2 className="size-4" />
            <span>Links & QR Studio</span>
          </Link>

          <Link
            to="/app/settings"
            className={
              location.pathname === "/app/settings"
                ? "flex items-center gap-2.5 rounded-xl bg-brand-teal px-3 py-2 text-sm font-bold text-[#071114]"
                : "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-surface-dark-muted hover:bg-surface-dark-elevated hover:text-surface-dark-foreground"
            }
          >
            <Settings className="size-4" />
            <span>Profile & Settings</span>
          </Link>

          {isStaff && (
            <Link
              to="/app/admin"
              className={
                location.pathname === "/app/admin"
                  ? "flex items-center gap-2.5 rounded-xl bg-brand-teal px-3 py-2 text-sm font-bold text-[#071114]"
                  : "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-surface-dark-muted hover:bg-surface-dark-elevated hover:text-surface-dark-foreground"
              }
            >
              <ShieldAlert className="size-4 text-brand-aqua" />
              <span>{isPlatformAdmin ? "Platform CMS & Admin" : "Moderation Queue"}</span>
            </Link>
          )}

          {/* Business Suite Section */}
          <div className="mt-4 hidden border-t border-surface-dark-border pt-4 md:block">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-bold tracking-wider text-surface-dark-muted uppercase">
                Business Suite
              </span>
              <Dialog open={orgModalOpen} onOpenChange={setOrgModalOpen}>
                <DialogTrigger asChild>
                  <button
                    type="button"
                    title="Create Business Workspace"
                    className="rounded p-1 text-brand-teal hover:bg-surface-dark-elevated"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create Business Feedback Workspace</DialogTitle>
                    <DialogDescription>
                      Set up a multi-member team inbox with department QR codes, structured rating
                      forms, categories, analytics, and audit logs.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateOrg} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="orgName">Organization name</Label>
                      <Input
                        id="orgName"
                        placeholder="e.g. Ashesi Student Council"
                        value={orgName}
                        onChange={(e) => {
                          setOrgName(e.target.value);
                          if (!orgSlug) setOrgSlug(normalizeSlug(e.target.value));
                        }}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="orgSlug">Workspace URL slug</Label>
                      <Input
                        id="orgSlug"
                        placeholder="ashesi-council"
                        value={orgSlug}
                        onChange={(e) => setOrgSlug(normalizeSlug(e.target.value))}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="orgWelcome">Public welcome statement</Label>
                      <Textarea
                        id="orgWelcome"
                        rows={3}
                        value={orgWelcome}
                        onChange={(e) => setOrgWelcome(e.target.value)}
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={creatingOrg}>
                      {creatingOrg ? "Creating..." : "Create Business Workspace"}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="mt-2 space-y-1">
              {viewer.organizations.map((org) => {
                const active = location.pathname.startsWith(`/app/org/${org.slug}`);
                return (
                  <Link
                    key={org.id}
                    to="/app/org/$orgSlug"
                    params={{ orgSlug: org.slug }}
                    className={
                      active
                        ? "flex items-center justify-between rounded-xl bg-brand-teal px-3 py-2 text-xs font-bold text-[#071114]"
                        : "flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-surface-dark-muted hover:bg-surface-dark-elevated hover:text-surface-dark-foreground"
                    }
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Building2 className="size-3.5 shrink-0" />
                      <span className="truncate">{org.name}</span>
                    </span>
                    <span className="text-[10px] uppercase opacity-75">{org.memberRole}</span>
                  </Link>
                );
              })}

              {viewer.organizations.length === 0 && (
                <button
                  type="button"
                  onClick={() => setOrgModalOpen(true)}
                  className="w-full rounded-xl border border-dashed border-surface-dark-border p-2.5 text-left text-xs text-surface-dark-muted hover:border-brand-teal hover:text-surface-dark-foreground"
                >
                  + Launch team workspace
                </button>
              )}
            </div>
          </div>
        </nav>

        {/* Bottom Profile Strip */}
        <div className="border-t border-surface-dark-border p-3">
          {viewer.profile.handle && (
            <Link
              to="/$handle"
              params={{ handle: viewer.profile.handle }}
              className="mb-2 flex items-center justify-between rounded-lg bg-surface-dark-elevated px-3 py-2 text-xs text-surface-dark-foreground hover:bg-surface-dark-elevated/80"
            >
              <span className="truncate font-ui font-semibold">@{viewer.profile.handle}</span>
              <ExternalLink className="size-3.5 text-brand-teal" />
            </Link>
          )}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-surface-dark-border py-1.5 text-xs text-surface-dark-muted hover:text-surface-dark-foreground"
            >
              {theme === "dark" ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
              {theme === "dark" ? "Light" : "Dark"}
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearAllClientSessions();
                toast.success("Signed out");
                await navigate({ to: "/" });
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-surface-dark-border py-1.5 text-xs text-surface-dark-muted hover:text-surface-dark-foreground"
            >
              <LogOut className="size-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1 bg-background">
        <Outlet />
      </div>
    </div>
  );
}
