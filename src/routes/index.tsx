import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  Check,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquare,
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
import type { IdentityMode } from "@/lib/tellio-rules";

export const Route = createFileRoute("/")({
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
  const [previewMode, setPreviewMode] = React.useState<IdentityMode>("anonymous");
  const activeDemo = DEMO_MODES[previewMode];

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader darkHero />

      <main className="flex-1">
        {/* Hero */}
        <section className="surface-hero relative overflow-hidden border-b border-surface-dark-border">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-teal/30 bg-brand-teal/10 px-3.5 py-1.5 text-xs font-semibold text-brand-aqua">
                <ShieldCheck className="size-3.5 text-brand-teal" />
                Zero fake messages • Zero paid reveals • PWA ready
              </div>

              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-surface-dark-foreground sm:text-5xl lg:text-6xl">
                Your voice, <span className="text-brand-teal">your terms.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-surface-dark-muted sm:text-lg">
                Tellio gives individuals, creators, and organizations a trusted link for honest
                two-way conversations. Senders never need an account and choose how they appear:
                <strong className="font-semibold text-surface-dark-foreground">
                  {" "}
                  anonymous, under a chosen name, or under their real name.
                </strong>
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

        {/* Tiers */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="text-center">
            <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
              Charge organizations, never respondents
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Three tiers built on one privacy core
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground">
              Every respondent participates free of charge with no account. No unmasking or sender
              hint feature is ever sold on any plan.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            <div className="flex flex-col rounded-2xl border border-border bg-card p-7">
              <h3 className="text-lg font-bold">Personal</h3>
              <p className="mt-1 text-sm text-muted-foreground">For individuals & students</p>
              <p className="mt-4 text-3xl font-extrabold">Free</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> 1 public shareable link
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> 1-on-1 private threads & owner
                  feed
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Anonymous, chosen name & real
                  name
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Two-way replies & recovery codes
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Watermarked reply share cards
                </li>
              </ul>
              <Button asChild variant="outline" className="mt-8 w-full">
                <Link to="/auth">Get started free</Link>
              </Button>
            </div>

            <div className="flex flex-col rounded-2xl border-2 border-brand-teal bg-card p-7 shadow-md">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">Pro</h3>
                <Badge className="bg-primary text-primary-foreground">Creators & Clubs</Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Control, curation & custom brand</p>
              <p className="mt-4 text-3xl font-extrabold">Pro</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Up to 15 links per profile
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Approval-first & Named-only
                  modes
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Curated public Q&A feed
                  publishing
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Custom brand colors &
                  unwatermarked cards
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal-deep" /> Downloadable SVG & PNG QR codes
                </li>
              </ul>
              <Button asChild className="mt-8 w-full font-semibold">
                <Link to="/auth">Start with Pro</Link>
              </Button>
            </div>

            <div className="flex flex-col rounded-2xl border border-surface-dark-border bg-surface-dark p-7 text-surface-dark-foreground">
              <h3 className="text-lg font-bold">Business Suite</h3>
              <p className="mt-1 text-sm text-surface-dark-muted">
                Companies, schools, churches & events
              </p>
              <p className="mt-4 text-3xl font-extrabold text-brand-teal">Workspace</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm text-surface-dark-muted">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal" /> Unlimited department, branch & event
                  QR links
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal" /> Team inbox (Admin, Responder, Viewer)
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal" /> Structured forms (ratings, choices,
                  text)
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal" /> Urgent keyword escalation alerts
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand-teal" /> Analytics, audited CSV export & audit
                  trail
                </li>
              </ul>
              <Button asChild className="mt-8 w-full font-semibold">
                <Link to="/auth">Launch Business Workspace</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
