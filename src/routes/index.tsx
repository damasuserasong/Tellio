import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  Check,
  EyeOff,
  KeyRound,
  Lock,
  Megaphone,
  MessageSquare,
  Minus,
  QrCode,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import * as React from "react";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPublicCatalogFn, getViewerFn } from "@/lib/tellio-api";
import {
  extractAuthCallbackErrorFromUrl,
  hasAuthCallbackParamsInUrl,
  waitForPendingSupabaseUrlAuth,
} from "@/lib/tellio-client-auth";
import {
  computeYearlySavingsPercent,
  formatMinorCurrency,
  type BillingInterval,
  type SupportedCurrency,
} from "@/lib/tellio-cms-defaults";
import type { IdentityMode } from "@/lib/tellio-rules";

export const Route = createFileRoute("/")({
  loader: () => getPublicCatalogFn(),
  head: () => ({
    meta: [
      { title: "Tellio — Your voice, your terms." },
      {
        name: "description",
        content:
          "Receive candid messages, host curated Q&A feeds, and run team feedback workflows — with respondent-controlled identity and transparent privacy.",
      },
    ],
  }),
  component: LandingPage,
});

const DEMO_MODES: Record<
  IdentityMode,
  {
    badge: string;
    senderLabel: string;
    subtitle: string;
    stored: string;
    neverStored: string;
    sampleMessage: string;
  }
> = {
  anonymous: {
    badge: "Anonymous Mode",
    senderLabel: "Teal Falcon",
    subtitle: "Auto-generated persistent alias scoped to this link only",
    stored: "Message text, 'Teal Falcon' alias, and per-link SHA-256 device cookie hash",
    neverStored: "Raw IP address, phone model, location, or any paid 'reveal' hint",
    sampleMessage:
      "Your product workshops are super energizing. Sharing the agenda a day ahead would help quieter members jump into Q&A.",
  },
  pseudonym: {
    badge: "Chosen Name Mode",
    senderLabel: "Nana K. (chosen name)",
    subtitle: "Unverified pen name chosen by the sender",
    stored: "Message text, chosen pen name, alias, and per-link hashed device token",
    neverStored: "Account profile, email address, or cross-link tracking identifier",
    sampleMessage:
      "Loved the Accra meetup panel! Could the next session cover how local teams handle mobile money subscriptions?",
  },
  named: {
    badge: "Real Name Mode",
    senderLabel: "Kwame Osei (self-declared)",
    subtitle: "Clearly marked as self-declared so owners have full context",
    stored: "Message text, self-declared name, and per-link hashed device token",
    neverStored: "Forced social login, contact scraping, or hidden browser telemetry",
    sampleMessage:
      "Following up from our chat after class — I'd love to help volunteer for next Friday's campus feedback booth.",
  },
};

function LandingPage() {
  const navigate = useNavigate();
  const catalog = Route.useLoaderData();
  const { settings, plans } = catalog;

  const [previewMode, setPreviewMode] = React.useState<IdentityMode>("anonymous");
  const [currency, setCurrency] = React.useState<SupportedCurrency>("GHS");
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");

  React.useEffect(() => {
    if (!hasAuthCallbackParamsInUrl() && !extractAuthCallbackErrorFromUrl()) return;
    void (async () => {
      if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
        window.location.replace(`/auth?mode=reset${window.location.hash}`);
        return;
      }
      await waitForPendingSupabaseUrlAuth();
      try {
        const viewer = await getViewerFn();
        if (viewer) {
          await navigate({ to: !viewer.profile.handle ? "/onboarding" : "/app/inbox" });
        }
      } catch {
        // Stay on landing page if callback was not an owner auth session
      }
    })();
  }, [navigate]);

  const activeDemo = DEMO_MODES[previewMode];

  const maxSavings = React.useMemo(() => {
    return plans.reduce((acc, p) => {
      const pct =
        currency === "GHS"
          ? computeYearlySavingsPercent(p.price_ghs_monthly, p.price_ghs_yearly)
          : computeYearlySavingsPercent(p.price_usd_monthly, p.price_usd_yearly);
      return Math.max(acc, pct);
    }, 0);
  }, [plans, currency]);

  return (
    <div className="flex min-h-screen flex-col">
      {settings.announcement_enabled && settings.announcement_text && (
        <div className="border-b border-brand-teal/25 bg-surface-dark px-4 py-2.5 text-center text-xs text-surface-dark-foreground">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2">
            <Megaphone className="size-3.5 text-brand-teal" />
            <span>{settings.announcement_text}</span>
            {settings.announcement_link_label && settings.announcement_link_url && (
              <a
                href={settings.announcement_link_url}
                className="inline-flex items-center gap-1 font-bold text-brand-aqua underline"
              >
                <span>{settings.announcement_link_label}</span>
                <ArrowRight className="size-3" />
              </a>
            )}
          </div>
        </div>
      )}

      <SiteHeader darkHero />

      <main className="flex-1">
        {/* Hero */}
        <section className="surface-hero relative overflow-hidden border-b border-surface-dark-border">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-teal/30 bg-brand-teal/10 px-3.5 py-1.5 text-xs font-semibold text-brand-aqua">
                <ShieldCheck className="size-3.5 text-brand-teal" />
                {settings.hero_badge}
              </div>

              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-surface-dark-foreground sm:text-5xl lg:text-6xl">
                {settings.hero_headline_prefix}{" "}
                <span className="text-brand-teal">{settings.hero_headline_accent}</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-surface-dark-muted sm:text-lg">
                {settings.hero_subheadline}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="xl" className="shadow-lg shadow-brand-teal/20">
                  <Link to="/auth">
                    Claim your Tellio link
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline-dark" size="xl">
                  <Link to="/$handle/$slug" params={{ handle: "ama", slug: "honest-notes" }}>
                    Try live sender page
                  </Link>
                </Button>
              </div>

              <div className="mt-8 grid grid-cols-3 gap-4 border-t border-surface-dark-border pt-6 text-xs sm:text-sm">
                <div>
                  <p className="font-bold text-surface-dark-foreground">2-Way Replies</p>
                  <p className="mt-0.5 text-surface-dark-muted">Via secret link or recovery code</p>
                </div>
                <div>
                  <p className="font-bold text-surface-dark-foreground">2 Chat Modes</p>
                  <p className="mt-0.5 text-surface-dark-muted">1-on-1 threads & curated feeds</p>
                </div>
                <div>
                  <p className="font-bold text-surface-dark-foreground">Business Suite</p>
                  <p className="mt-0.5 text-surface-dark-muted">QR forms, team inbox & analytics</p>
                </div>
              </div>
            </div>

            {/* Interactive Identity Simulator Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-surface-dark-border bg-surface-dark-elevated/95 p-5 shadow-2xl sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wider text-brand-aqua uppercase">
                    Interactive Identity Preview
                  </span>
                  <Badge className="bg-brand-teal/15 text-brand-aqua hover:bg-brand-teal/20">
                    {activeDemo.badge}
                  </Badge>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-surface-dark p-1">
                  {(
                    [
                      { id: "anonymous", label: "Anonymous", icon: EyeOff },
                      { id: "pseudonym", label: "Chosen Name", icon: Sparkles },
                      { id: "named", label: "Real Name", icon: UserCheck },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const selected = previewMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPreviewMode(item.id)}
                        className={
                          selected
                            ? "flex items-center justify-center gap-1.5 rounded-lg bg-brand-teal px-2.5 py-2 text-xs font-bold text-[#071114] transition-all"
                            : "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-surface-dark-muted transition-colors hover:text-surface-dark-foreground"
                        }
                      >
                        <Icon className="size-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 rounded-xl border border-surface-dark-border bg-surface-dark p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-brand-teal">
                      Owner sees: {activeDemo.senderLabel}
                    </span>
                    <span className="font-ui text-surface-dark-muted">Just now</span>
                  </div>
                  <p className="mt-1 text-[11px] text-surface-dark-muted">{activeDemo.subtitle}</p>
                  <p className="mt-3 text-sm leading-relaxed text-surface-dark-foreground">
                    “{activeDemo.sampleMessage}”
                  </p>
                </div>

                <div className="mt-4 space-y-2.5 rounded-xl border border-surface-dark-border/80 bg-surface-dark/60 p-3.5 font-ui text-xs">
                  <div className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-brand-teal" />
                    <p className="text-surface-dark-muted">
                      <strong className="text-surface-dark-foreground">Logged:</strong>{" "}
                      {activeDemo.stored}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 size-3.5 shrink-0 text-brand-aqua" />
                    <p className="text-surface-dark-muted">
                      <strong className="text-surface-dark-foreground">Never logged:</strong>{" "}
                      {activeDemo.neverStored}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Private Threads vs Group Feed */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
              Built around telling, sharing & communicating
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              One platform, two conversation formats
            </h2>
            <p className="mt-3 text-muted-foreground">
              Run sensitive one-on-one threads and live group Q&A feeds side by side on separate
              links — all inside an installable app with zero WhatsApp or external platform lock-in.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-7 shadow-sm">
              <div className="inline-flex size-11 items-center justify-center rounded-xl bg-accent text-foreground">
                <MessageSquare className="size-5 text-brand-teal-deep" />
              </div>
              <h3 className="mt-5 text-xl font-bold">Private 1-on-1 Threads</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Every sender gets a private conversation with you. After sending their first
                message, they receive a one-time private thread link and a recovery code (
                <code className="rounded bg-muted px-1.5 py-0.5 font-ui text-xs">TL-XXXX-XXXX</code>
                ) to read your reply and keep talking — with no account.
              </p>
              <ul className="mt-5 space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" />
                  Open, Approval-first, or Named-only link modes
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" />
                  Owner-private labels invisible to the respondent
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" />
                  Continue previous chat or start fresh on return visits
                </li>
              </ul>
              <div className="mt-6">
                <Button asChild variant="outline" size="sm">
                  <Link to="/$handle/$slug" params={{ handle: "ama", slug: "honest-notes" }}>
                    Open Private Link Demo
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-7 shadow-sm">
              <div className="inline-flex size-11 items-center justify-center rounded-xl bg-accent text-foreground">
                <Users className="size-5 text-brand-teal-deep" />
              </div>
              <h3 className="mt-5 text-xl font-bold">Group-Style Curated Feed</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Ideal for townhalls, classrooms, clubs, and live events. Messages arrive in a single
                stream tagged with consistent aliases so you can follow who said what without
                learning who they are — and publish selected Q&As to everyone.
              </p>
              <ul className="mt-5 space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" />
                  Owner-only stream by default or owner-curated publishing
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" />
                  Quote-reply, pin highlights, and mark questions answered
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" />
                  Export branded Shareable Reply Cards (SVG/PNG)
                </li>
              </ul>
              <div className="mt-6">
                <Button asChild variant="outline" size="sm">
                  <Link to="/$handle/$slug" params={{ handle: "ama", slug: "townhall-qa" }}>
                    Open Curated Feed Demo
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Business Suite Highlight */}
        <section className="border-y border-border bg-secondary/45 py-16 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-foreground">
                  <Building2 className="size-3.5 text-brand-teal-deep" />
                  Tellio Business Suite
                </div>
                <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
                  Honest workplace & customer feedback, run as a team workflow
                </h2>
                <p className="mt-3 text-muted-foreground">
                  Companies, schools, churches, NGOs, shops, and event hosts use Tellio QR links at
                  counters, classrooms, and halls. Staff and visitors trust the channel because even
                  workspace admins cannot unmask an anonymous sender.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-card p-4">
                    <QrCode className="size-5 text-brand-teal-deep" />
                    <h3 className="mt-2 text-sm font-bold">Department QR & Forms</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Print-ready QR codes plus optional 1–5 star ratings and multiple-choice
                      fields.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <KeyRound className="size-5 text-brand-teal-deep" />
                    <h3 className="mt-2 text-sm font-bold">Role-Based Team Inbox</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Admin, Responder, and Viewer roles with status tracking, tags, and audit logs.
                    </p>
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <Button asChild>
                    <Link
                      to="/$handle/$slug"
                      params={{ handle: "erasong-hub", slug: "front-desk" }}
                    >
                      Test Business QR Form
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/anonymity">Read Workplace Privacy Guarantee</Link>
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-surface-dark-border bg-surface-dark p-6 text-surface-dark-foreground shadow-xl">
                  <div className="flex items-center justify-between border-b border-surface-dark-border pb-4">
                    <div>
                      <p className="text-xs font-semibold text-brand-teal">Erasong Campus Hub</p>
                      <h3 className="text-lg font-bold">Team Triage & Escalation</h3>
                    </div>
                    <Badge className="bg-brand-teal text-[#071114]">Business Workspace</Badge>
                  </div>

                  <div className="mt-4 space-y-3 font-ui text-xs">
                    <div className="rounded-xl border border-surface-dark-border bg-surface-dark-elevated p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-brand-aqua">
                          Calm Otter • Front Desk QR
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-brand-teal/20 px-2 py-0.5 text-[11px] text-brand-aqua">
                            Facilities • 4★
                          </span>
                          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">
                            In Progress
                          </span>
                        </div>
                      </div>
                      <p className="mt-2 text-surface-dark-foreground">
                        “Quiet study room WiFi dropped twice this afternoon, though the host handled
                        the backup hotspot smoothly.”
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-1 text-center">
                      <div className="rounded-xl border border-surface-dark-border bg-surface-dark-elevated p-3">
                        <p className="text-lg font-bold text-brand-teal">94%</p>
                        <p className="text-[11px] text-surface-dark-muted">Resolution Rate</p>
                      </div>
                      <div className="rounded-xl border border-surface-dark-border bg-surface-dark-elevated p-3">
                        <p className="text-lg font-bold text-surface-dark-foreground">18m</p>
                        <p className="text-[11px] text-surface-dark-muted">Median First Reply</p>
                      </div>
                      <div className="rounded-xl border border-surface-dark-border bg-surface-dark-elevated p-3">
                        <p className="text-lg font-bold text-brand-aqua">0</p>
                        <p className="text-[11px] text-surface-dark-muted">Sender IPs Stored</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Dynamic CMS Packages & Pricing */}
        <section id="pricing" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="text-center">
            <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
              Charge organizations, never respondents
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Packages built on one privacy core
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground">
              Every respondent participates free of charge with no account. No unmasking or sender
              hint feature is ever sold on any package.
            </p>

            {/* Currency & Billing Cycle Switcher */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex rounded-xl border border-border bg-secondary/50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCurrency("GHS")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    currency === "GHS"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  GHS (GH₵ • Mobile Money & Card)
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency("USD")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    currency === "USD"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  USD ($ • Global Card)
                </button>
              </div>

              <div className="inline-flex rounded-xl border border-border bg-secondary/50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInterval("monthly")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    interval === "monthly"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setInterval("yearly")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    interval === "yearly"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Yearly {maxSavings > 0 ? `(Save up to ${maxSavings}%)` : ""}
                </button>
              </div>
            </div>
          </div>

          <div
            className={`mt-12 grid gap-6 ${
              plans.length >= 4 ? "md:grid-cols-2 lg:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            {plans.map((pkg) => {
              const isDarkCard = pkg.id === "business";
              const minorPrice =
                currency === "GHS"
                  ? interval === "yearly" && pkg.price_ghs_yearly > 0
                    ? pkg.price_ghs_yearly
                    : pkg.price_ghs_monthly
                  : interval === "yearly" && pkg.price_usd_yearly > 0
                    ? pkg.price_usd_yearly
                    : pkg.price_usd_monthly;

              return (
                <div
                  key={pkg.id}
                  className={`flex flex-col rounded-2xl p-7 ${
                    isDarkCard
                      ? "border border-surface-dark-border bg-surface-dark text-surface-dark-foreground"
                      : pkg.is_highlighted
                        ? "border-2 border-brand-teal bg-card shadow-md"
                        : "border border-border bg-card"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold">{pkg.name}</h3>
                    {pkg.badge_text && (
                      <Badge
                        className={
                          isDarkCard
                            ? "bg-brand-teal/15 text-brand-aqua"
                            : "bg-primary text-primary-foreground"
                        }
                      >
                        {pkg.badge_text}
                      </Badge>
                    )}
                  </div>

                  <p
                    className={`mt-1 text-sm ${
                      isDarkCard ? "text-surface-dark-muted" : "text-muted-foreground"
                    }`}
                  >
                    {pkg.tagline}
                  </p>

                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span
                      className={`text-3xl font-extrabold ${isDarkCard ? "text-brand-teal" : ""}`}
                    >
                      {formatMinorCurrency(minorPrice, currency)}
                    </span>
                    {minorPrice > 0 && (
                      <span
                        className={`text-xs font-medium ${
                          isDarkCard ? "text-surface-dark-muted" : "text-muted-foreground"
                        }`}
                      >
                        /{interval === "yearly" ? "year" : "month"}
                      </span>
                    )}
                  </div>

                  <ul
                    className={`mt-6 flex-1 space-y-2.5 text-sm ${
                      isDarkCard ? "text-surface-dark-muted" : ""
                    }`}
                  >
                    {pkg.marketing_features.map((feat, idx) => (
                      <li
                        key={idx}
                        className={`flex items-start gap-2 ${feat.included ? "" : "opacity-55"}`}
                      >
                        {feat.included ? (
                          <Check
                            className={`mt-0.5 size-4 shrink-0 ${
                              isDarkCard ? "text-brand-teal" : "text-brand-teal-deep"
                            }`}
                          />
                        ) : (
                          <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        )}
                        <span>{feat.label}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    asChild
                    variant={pkg.id === "free" && !pkg.is_highlighted ? "outline" : "default"}
                    className="mt-8 w-full font-semibold"
                  >
                    <Link to="/auth">{pkg.cta_label}</Link>
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
