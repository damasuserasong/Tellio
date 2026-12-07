import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Copy,
  Dices,
  Download,
  MessageSquare,
  Smartphone,
  Users,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { useThemeAndPwa } from "@/components/pwa/ThemeAndPwaProvider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { checkHandleFn, completeOnboardingFn, getViewerFn } from "@/lib/tellio-api";
import {
  extractAuthCallbackErrorFromUrl,
  waitForPendingSupabaseUrlAuth,
} from "@/lib/tellio-client-auth";
import {
  normalizeHandle,
  normalizeSlug,
  pickRandomPrompt,
  type IdentityMode,
  type LinkType,
} from "@/lib/tellio-rules";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [{ title: "Set up your Tellio profile — Tellio" }],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const { canInstallPwa, isIosSafariNeedsInstall, promptInstall } = useThemeAndPwa();

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [handle, setHandle] = React.useState("");
  const [handleStatus, setHandleStatus] = React.useState<{
    checking: boolean;
    available: boolean | null;
    reason: string | null;
  }>({ checking: false, available: null, reason: null });
  const [displayName, setDisplayName] = React.useState("");
  const [bio, setBio] = React.useState("");
  const [ageConfirmed, setAgeConfirmed] = React.useState(false);

  const [linkType, setLinkType] = React.useState<LinkType>("private_threads");
  const [linkTitle, setLinkTitle] = React.useState("Send me an honest message");
  const [linkSlug, setLinkSlug] = React.useState("messages");
  const [linkPrompt, setLinkPrompt] = React.useState(() => pickRandomPrompt());
  const [allowedIdentities, setAllowedIdentities] = React.useState<IdentityMode[]>([
    "anonymous",
    "pseudonym",
    "named",
  ]);
  const [saving, setSaving] = React.useState(false);
  const [createdRoute, setCreatedRoute] = React.useState<{ handle: string; slug: string } | null>(
    null,
  );

  React.useEffect(() => {
    void (async () => {
      const callbackErr = extractAuthCallbackErrorFromUrl();
      if (callbackErr) {
        toast.error(callbackErr);
      }
      await waitForPendingSupabaseUrlAuth();
      const viewer = await getViewerFn();
      if (!viewer) {
        await navigate({ to: "/auth" });
        return;
      }
      if (viewer.profile.display_name) setDisplayName(viewer.profile.display_name);
      if (viewer.profile.handle) {
        setHandle(viewer.profile.handle);
      }
    })();
  }, [navigate]);

  React.useEffect(() => {
    const clean = normalizeHandle(handle);
    if (!clean) {
      setHandleStatus({ checking: false, available: null, reason: null });
      return;
    }
    setHandleStatus((prev) => ({ ...prev, checking: true }));
    const timer = setTimeout(() => {
      void checkHandleFn({ data: { handle: clean } }).then((res) => {
        setHandleStatus({
          checking: false,
          available: res.available,
          reason: res.reason,
        });
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [handle]);

  function toggleIdentity(mode: IdentityMode) {
    setAllowedIdentities((prev) => {
      if (prev.includes(mode)) {
        return prev.length > 1 ? prev.filter((m) => m !== mode) : prev;
      }
      return [...prev, mode];
    });
  }

  async function handleFinishOnboarding(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await completeOnboardingFn({
        data: {
          handle,
          displayName,
          bio,
          ageConfirmed,
          linkSlug,
          linkTitle,
          linkPrompt,
          linkType,
          allowedIdentities,
        },
      });
      setCreatedRoute(result);
      setStep(3);
      toast.success("Your Tellio link is live!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete setup");
    } finally {
      setSaving(false);
    }
  }

  const shareUrl =
    typeof window !== "undefined" && createdRoute
      ? `${window.location.origin}/${createdRoute.handle}/${createdRoute.slug}`
      : createdRoute
        ? `https://mitellio.com/${createdRoute.handle}/${createdRoute.slug}`
        : "";

  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between">
          <TellioLogo size="sm" />
          <span className="font-ui text-xs font-semibold text-muted-foreground">
            Step {step} of 3
          </span>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">
                  Claim your public profile
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Owners are publicly known on Tellio so respondents know exactly who they are
                  talking to.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="handle">Unique handle</Label>
                <div className="flex items-center rounded-lg border border-input bg-background px-3 focus-within:ring-1 focus-within:ring-ring">
                  <span className="font-ui text-sm text-muted-foreground">mitellio.com/</span>
                  <input
                    id="handle"
                    value={handle}
                    onChange={(e) => setHandle(normalizeHandle(e.target.value))}
                    placeholder="yourname"
                    className="h-10 flex-1 bg-transparent pl-1 text-sm font-semibold focus:outline-none"
                  />
                </div>
                {handle && (
                  <p
                    className={
                      handleStatus.available
                        ? "text-xs font-medium text-brand-teal-deep"
                        : "text-xs font-medium text-destructive"
                    }
                  >
                    {handleStatus.checking
                      ? "Checking handle..."
                      : handleStatus.available
                        ? `✓ @${normalizeHandle(handle)} is available`
                        : handleStatus.reason}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onb-name">Display name</Label>
                <Input
                  id="onb-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ama Mensah"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onb-bio">Short bio (shown on your sender page)</Label>
                <Textarea
                  id="onb-bio"
                  rows={3}
                  maxLength={280}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell people what kind of feedback, questions, or ideas you welcome..."
                />
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3.5">
                <Checkbox
                  id="ageGate"
                  checked={ageConfirmed}
                  onCheckedChange={(v) => setAgeConfirmed(Boolean(v))}
                />
                <Label htmlFor="ageGate" className="text-xs leading-relaxed font-normal">
                  I confirm that I am at least 16 years old and agree to Tellio's{" "}
                  <Link to="/terms" className="font-semibold underline">
                    Community Guidelines
                  </Link>
                  .
                </Label>
              </div>

              <Button
                type="button"
                size="xl"
                className="w-full"
                disabled={!handleStatus.available || !displayName.trim() || !ageConfirmed}
                onClick={() => setStep(2)}
              >
                Next: Configure your first link
                <ArrowRight className="size-4" />
              </Button>
            </div>
          )}

          {step === 2 && (
            <form onSubmit={handleFinishOnboarding} className="space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Create your first link</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose whether messages open private 1-on-1 threads or land in a group-style Q&A
                  feed.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setLinkType("private_threads")}
                  className={
                    linkType === "private_threads"
                      ? "rounded-xl border-2 border-brand-teal bg-accent/40 p-4 text-left"
                      : "rounded-xl border border-border p-4 text-left hover:bg-secondary/40"
                  }
                >
                  <MessageSquare className="size-5 text-brand-teal-deep" />
                  <p className="mt-2 text-sm font-bold">Private 1-on-1 Threads</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Separate private chat per sender with two-way replies.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setLinkType("group_feed")}
                  className={
                    linkType === "group_feed"
                      ? "rounded-xl border-2 border-brand-teal bg-accent/40 p-4 text-left"
                      : "rounded-xl border border-border p-4 text-left hover:bg-secondary/40"
                  }
                >
                  <Users className="size-5 text-brand-teal-deep" />
                  <p className="mt-2 text-sm font-bold">Group-Style Feed</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Shared Q&A stream tagged with persistent aliases.
                  </p>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="linkTitle">Link title</Label>
                  <Input
                    id="linkTitle"
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="linkSlug">Link slug</Label>
                  <Input
                    id="linkSlug"
                    value={linkSlug}
                    onChange={(e) => setLinkSlug(normalizeSlug(e.target.value))}
                    placeholder="messages"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="linkPrompt">Welcome prompt</Label>
                  <button
                    type="button"
                    onClick={() => setLinkPrompt((cur) => pickRandomPrompt(cur))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-teal-deep hover:underline"
                  >
                    <Dices className="size-3.5" />
                    Roll prompt dice
                  </button>
                </div>
                <Textarea
                  id="linkPrompt"
                  rows={2}
                  value={linkPrompt}
                  onChange={(e) => setLinkPrompt(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Allowed sender identity modes</Label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "anonymous", label: "Anonymous (Alias)" },
                      { id: "pseudonym", label: "Chosen Name" },
                      { id: "named", label: "Real Name" },
                    ] as const
                  ).map((item) => {
                    const active = allowedIdentities.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleIdentity(item.id)}
                        className={
                          active
                            ? "inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground"
                            : "inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-muted-foreground"
                        }
                      >
                        {active && <Check className="size-3.5" />}
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button type="submit" size="xl" className="flex-1" disabled={saving}>
                  {saving ? "Creating link..." : "Launch my Tellio link"}
                </Button>
              </div>
            </form>
          )}

          {step === 3 && createdRoute && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/20 text-brand-teal-deep">
                <Check className="size-7" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold">Your Tellio link is live!</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Share it in your bio, group chat, or event slide to start receiving messages.
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/50 p-3 text-left font-ui text-xs sm:text-sm">
                <span className="flex-1 truncate font-semibold">{shareUrl}</span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    toast.success("Link copied to clipboard");
                  }}
                >
                  <Copy className="size-3.5" />
                  Copy
                </Button>
              </div>

              {(canInstallPwa || isIosSafariNeedsInstall) && (
                <div className="rounded-xl border border-brand-teal/35 bg-accent/35 p-4 text-left text-xs">
                  <div className="flex items-center gap-2 font-bold text-foreground">
                    <Smartphone className="size-4 text-brand-teal-deep" />
                    Install Tellio on your home screen
                  </div>
                  {canInstallPwa ? (
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <p className="text-muted-foreground">
                        Get instant inbox access and Web Push notifications like a native chat app.
                      </p>
                      <Button type="button" size="sm" onClick={() => void promptInstall()}>
                        <Download className="size-3.5" />
                        Install
                      </Button>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-muted-foreground">
                      On iPhone/iPad Safari, tap <strong>Share</strong> →{" "}
                      <strong>Add to Home Screen</strong> to enable Web Push alerts.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3">
                <Button asChild size="lg">
                  <Link to="/app/inbox">Open Owner Inbox</Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link
                    to="/$handle/$slug"
                    params={{ handle: createdRoute.handle, slug: createdRoute.slug }}
                  >
                    Preview Sender Page
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
