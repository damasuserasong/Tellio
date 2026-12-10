import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import {
  Check,
  Copy,
  Dices,
  ExternalLink,
  EyeOff,
  HeartHandshake,
  KeyRound,
  Lock,
  MessageSquare,
  Pin,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Users,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { getPublicCatalogFn, getPublicSenderFn, sendRespondentMessageFn } from "@/lib/tellio-api";
import { getPublicAppOrigin } from "@/lib/tellio-client-auth";
import {
  pickRandomPrompt,
  type IdentityMode,
  type StructuredFormAnswers,
} from "@/lib/tellio-rules";

export const Route = createFileRoute("/$handle/$slug")({
  loader: async ({ params }) => {
    const [sender, catalog] = await Promise.all([
      getPublicSenderFn({ data: { handle: params.handle, slug: params.slug } }),
      getPublicCatalogFn(),
    ]);
    return { sender, catalog };
  },
  head: ({ loaderData, params }) => {
    const sender = loaderData?.sender;
    const origin = getPublicAppOrigin();
    const ogImageUrl = `${origin}/og-image.png`;
    const socialTitle = sender
      ? `${sender.ownerDisplayName}: "${sender.link.title}"`
      : `Message @${params.handle} on Tellio`;
    const socialDesc =
      sender?.link.prompt || "No account needed. Choose anonymous, a pen name, or your real name.";
    return {
      meta: [
        {
          title: sender
            ? `${sender.link.title} — ${sender.ownerDisplayName} on Tellio`
            : `Message @${params.handle} — Tellio`,
        },
        {
          name: "description",
          content:
            sender?.link.prompt ||
            sender?.ownerBio ||
            "Send a message on your terms — anonymous, chosen name, or real name.",
        },
        { property: "og:title", content: socialTitle },
        { property: "og:description", content: socialDesc },
        { property: "og:url", content: `${origin}/${params.handle}/${params.slug}` },
        { property: "og:image", content: ogImageUrl },
        { name: "twitter:title", content: socialTitle },
        { name: "twitter:description", content: socialDesc },
        { name: "twitter:image", content: ogImageUrl },
      ],
    };
  },
  component: PublicSenderPage,
});

function PublicSenderPage() {
  const { sender: data, catalog } = Route.useLoaderData();
  const router = useRouter();
  const params = Route.useParams();

  const initialMode: IdentityMode =
    data?.link.allowedIdentities[0] ??
    (data?.link.access === "named_only" ? "pseudonym" : "anonymous");

  const [identityMode, setIdentityMode] = React.useState<IdentityMode>(initialMode);
  const [displayName, setDisplayName] = React.useState("");
  const [body, setBody] = React.useState("");
  const [activePrompt, setActivePrompt] = React.useState(data?.link.prompt || "");
  const [continuityMode, setContinuityMode] = React.useState<"continue" | "new">(
    data?.link.defaultContinuity ?? "continue",
  );
  const [formAnswers, setFormAnswers] = React.useState<StructuredFormAnswers>({});
  const [challengeAnswer, setChallengeAnswer] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState("");
  const [turnstileNonce, setTurnstileNonce] = React.useState(0);
  const [sending, setSending] = React.useState(false);

  const [receipt, setReceipt] = React.useState<{
    threadType: "private" | "feed";
    threadState: "pending" | "open";
    moderationState: "visible" | "pending_review" | "hidden";
    aliasAssigned: string;
    privateThreadSecret: string | null;
    recoveryCodeDisplay: string | null;
    continuedExistingThread: boolean;
    selfHarmSupport: boolean;
  } | null>(null);

  if (!data) {
    return (
      <div className="surface-hero flex min-h-screen flex-col items-center justify-center px-4 py-12 text-center">
        <TellioLogo tone="dark" size="md" />
        <h1 className="mt-6 text-2xl font-extrabold text-surface-dark-foreground">
          Link not found
        </h1>
        <p className="mt-2 max-w-md text-sm text-surface-dark-muted">
          We couldn't find{" "}
          <code className="text-brand-aqua">
            @{params.handle}/{params.slug}
          </code>
          . The owner may have renamed or deleted this link.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Go to Tellio</Link>
        </Button>
      </div>
    );
  }

  const { link, formTemplate, deviceContinuity, publishedFeed, challenge } = data;
  const isPaused = link.status !== "active";

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await sendRespondentMessageFn({
        data: {
          handle: data!.handle,
          slug: link.slug,
          identityMode,
          displayName: identityMode === "anonymous" ? undefined : displayName,
          body,
          continuityMode,
          formAnswers,
          challengeToken: challenge.token,
          challengeAnswer,
          turnstileResponse: turnstileToken || undefined,
          idempotencyKey,
        },
      });
      setReceipt(res);
      setBody("");
      setChallengeAnswer("");
      await router.invalidate();
      toast.success("Message delivered!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
      setTurnstileToken("");
      setTurnstileNonce((n) => n + 1);
    }
  }

  const privateThreadUrl = receipt?.privateThreadSecret
    ? `${getPublicAppOrigin()}/t/${receipt.privateThreadSecret}`
    : null;

  return (
    <div className="min-h-screen bg-background">
      {/* Top Bar */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link to="/">
            <TellioLogo size="sm" />
          </Link>
          <div className="flex items-center gap-3 text-xs font-medium">
            <Link
              to="/recover"
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <KeyRound className="size-3.5 text-brand-teal-deep" />
              Have a code?
            </Link>
            <Link
              to="/anonymity"
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <ShieldCheck className="size-3.5 text-brand-teal-deep" />
              Privacy Guarantee
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {/* Owner Header */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
          <div className="flex items-start gap-4">
            <div
              className="flex size-13 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-[#071114]"
              style={{ backgroundColor: data.brandColor || "#00C7B7" }}
            >
              {data.ownerDisplayName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/$handle"
                  params={{ handle: data.handle }}
                  className="text-lg font-extrabold hover:underline"
                >
                  {data.ownerDisplayName}
                </Link>
                <Badge variant="secondary" className="text-[11px]">
                  {link.type === "group_feed" ? (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" /> Group Q&A Feed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="size-3" /> Private 1-on-1 Thread
                    </span>
                  )}
                </Badge>
                {link.access === "approval_first" && (
                  <Badge variant="outline" className="text-[11px]">
                    Approval-first
                  </Badge>
                )}
              </div>
              <p className="font-ui text-xs text-muted-foreground">@{data.handle}</p>
              <h1 className="mt-2 text-base font-bold text-foreground">{link.title}</h1>
            </div>
          </div>

          {activePrompt && (
            <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-brand-teal/25 bg-accent/45 p-3.5">
              <p className="text-sm font-medium text-foreground">“{activePrompt}”</p>
              <button
                type="button"
                title="Try another prompt idea"
                onClick={() =>
                  setActivePrompt((cur) => {
                    const pool = catalog.prompts.map((p) => p.text);
                    if (pool.length === 0) return pickRandomPrompt(cur);
                    const nextPool = pool.filter((p) => p !== cur);
                    const list = nextPool.length > 0 ? nextPool : pool;
                    return list[Math.floor(Math.random() * list.length)] ?? pickRandomPrompt(cur);
                  })
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground shadow-2xs hover:bg-secondary"
              >
                <Dices className="size-3.5 text-brand-teal-deep" />
                Dice
              </button>
            </div>
          )}
        </div>

        {/* Receipt Card after sending */}
        {receipt ? (
          <div className="mt-6 space-y-4 rounded-2xl border-2 border-brand-teal bg-card p-6 shadow-md">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Check className="size-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold">Message sent!</h2>
                <p className="text-xs text-muted-foreground">
                  Delivered as <strong className="text-foreground">{receipt.aliasAssigned}</strong>
                  {receipt.threadState === "pending"
                    ? " • Pending owner approval before opening the thread"
                    : ""}
                </p>
              </div>
            </div>

            {receipt.selfHarmSupport && (
              <div className="rounded-xl border border-brand-teal/40 bg-accent/50 p-4 text-xs leading-relaxed">
                <div className="flex items-center gap-2 font-bold text-foreground">
                  <HeartHandshake className="size-4 text-brand-teal-deep" />
                  You don't have to carry difficult moments alone
                </div>
                <p className="mt-1 text-muted-foreground">
                  If you or someone close to you is going through a crisis, confidential trained
                  listeners are available right now:
                </p>
                <ul className="mt-2 space-y-1 font-ui text-muted-foreground">
                  {catalog.settings.helplines.map((h, i) => (
                    <li key={i}>
                      <strong className="text-foreground">{h.region}:</strong>{" "}
                      {h.url ? (
                        <a
                          href={h.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold underline"
                        >
                          {h.contact}
                        </a>
                      ) : (
                        h.contact
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {receipt.privateThreadSecret && receipt.recoveryCodeDisplay && (
              <div className="space-y-3 rounded-xl border border-surface-dark-border bg-surface-dark p-5 text-surface-dark-foreground">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wider text-brand-teal uppercase">
                    Save your private reply pass (shown once)
                  </span>
                  <Lock className="size-4 text-brand-aqua" />
                </div>
                <p className="text-xs leading-relaxed text-surface-dark-muted">
                  Tellio never asks for your email or phone. Save this recovery code or link to read{" "}
                  {data.ownerDisplayName}'s reply and continue chatting.
                </p>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-surface-dark-border bg-surface-dark-elevated p-3">
                    <p className="text-[11px] text-surface-dark-muted">Recovery Code</p>
                    <p className="mt-0.5 font-ui text-base font-extrabold tracking-wider text-brand-aqua">
                      {receipt.recoveryCodeDisplay}
                    </p>
                  </div>
                  <div className="rounded-lg border border-surface-dark-border bg-surface-dark-elevated p-3">
                    <p className="text-[11px] text-surface-dark-muted">Private Thread Link</p>
                    <p className="mt-0.5 truncate font-ui text-xs text-surface-dark-foreground">
                      {privateThreadUrl}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        `Tellio Recovery Code: ${receipt.recoveryCodeDisplay}\nPrivate Thread: ${privateThreadUrl}`,
                      );
                      toast.success("Recovery pass copied!");
                    }}
                  >
                    <Copy className="size-3.5" />
                    Copy Recovery Pass
                  </Button>
                  <Button asChild variant="outline-dark" size="sm">
                    <Link to="/t/$secret" params={{ secret: receipt.privateThreadSecret }}>
                      Open Private Thread
                      <ExternalLink className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => setReceipt(null)}>
                Send another message
              </Button>
            </div>
          </div>
        ) : isPaused ? (
          <div className="mt-6 rounded-2xl border border-border bg-card p-8 text-center">
            <h2 className="text-lg font-bold">This link is temporarily paused</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.ownerDisplayName} has paused new messages on this link for now.
            </p>
          </div>
        ) : (
          /* Message Composer */
          <form
            onSubmit={handleSend}
            className="mt-6 space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xs"
          >
            {/* Identity Selector */}
            <div className="space-y-2">
              <Label className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                1. Choose how you appear
              </Label>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      id: "anonymous",
                      label: "Anonymous",
                      sub: `Alias: ${deviceContinuity.previewAlias}`,
                      icon: EyeOff,
                    },
                    {
                      id: "pseudonym",
                      label: "Chosen Name",
                      sub: "Any pen name",
                      icon: Sparkles,
                    },
                    {
                      id: "named",
                      label: "Real Name",
                      sub: "Self-declared",
                      icon: UserCheck,
                    },
                  ] as const
                )
                  .filter(
                    (opt) =>
                      link.allowedIdentities.includes(opt.id) &&
                      !(link.access === "named_only" && opt.id === "anonymous"),
                  )
                  .map((opt) => {
                    const Icon = opt.icon;
                    const active = identityMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setIdentityMode(opt.id)}
                        className={
                          active
                            ? "flex flex-col items-start rounded-xl border-2 border-brand-teal bg-accent/40 p-3 text-left transition-all"
                            : "flex flex-col items-start rounded-xl border border-border p-3 text-left transition-colors hover:bg-secondary/40"
                        }
                      >
                        <div className="flex items-center gap-1.5 text-sm font-bold">
                          <Icon className="size-4 text-brand-teal-deep" />
                          {opt.label}
                        </div>
                        <span className="mt-0.5 font-ui text-[11px] text-muted-foreground">
                          {opt.sub}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {identityMode !== "anonymous" && (
              <div className="space-y-1.5">
                <Label htmlFor="senderName">
                  {identityMode === "named"
                    ? "Your name (labelled self-declared)"
                    : "Your chosen pen name"}
                </Label>
                <Input
                  id="senderName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={identityMode === "named" ? "e.g. Kwame Osei" : "e.g. Night Owl"}
                  minLength={2}
                  maxLength={60}
                  required
                />
              </div>
            )}

            {/* Continuity Option if previous thread exists */}
            {link.type === "private_threads" && deviceContinuity.hasOpenPrivateThread && (
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                <p className="text-xs font-bold">Previous conversation detected on this browser</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setContinuityMode("continue")}
                    className={
                      continuityMode === "continue"
                        ? "rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                        : "rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium"
                    }
                  >
                    Continue previous chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setContinuityMode("new")}
                    className={
                      continuityMode === "new"
                        ? "rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                        : "rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium"
                    }
                  >
                    Start a new chat
                  </button>
                </div>
              </div>
            )}

            {/* Structured Form Fields (Business Suite) */}
            {formTemplate && formTemplate.fields.length > 0 && (
              <div className="space-y-4 rounded-xl border border-border bg-secondary/25 p-4">
                <div>
                  <p className="text-xs font-bold tracking-wider text-brand-teal-deep uppercase">
                    {formTemplate.name}
                  </p>
                  {formTemplate.description && (
                    <p className="text-xs text-muted-foreground">{formTemplate.description}</p>
                  )}
                </div>

                {formTemplate.fields.map((field) => (
                  <div key={field.id} className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {field.label}
                      {field.required && <span className="ml-1 text-destructive">*</span>}
                    </Label>

                    {field.type === "rating" && (
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const current = Number(formAnswers[field.id] ?? 0);
                          const filled = star <= current;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() =>
                                setFormAnswers((prev) => ({ ...prev, [field.id]: star }))
                              }
                              className={
                                filled
                                  ? "inline-flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"
                                  : "inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
                              }
                            >
                              <Star className="size-4 fill-current" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {field.type === "choice" && field.options && (
                      <div className="flex flex-wrap gap-2">
                        {field.options.map((opt) => {
                          const selected = formAnswers[field.id] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setFormAnswers((prev) => ({ ...prev, [field.id]: opt }))
                              }
                              className={
                                selected
                                  ? "rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"
                                  : "rounded-full border border-border bg-card px-3 py-1 text-xs font-medium hover:bg-secondary"
                              }
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {field.type === "short_text" && (
                      <Input
                        value={String(formAnswers[field.id] ?? "")}
                        onChange={(e) =>
                          setFormAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        required={Boolean(field.required)}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Message Body */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="msgBody">Your message</Label>
                <span className="font-ui text-[11px] text-muted-foreground">
                  {body.length}/2000
                </span>
              </div>
              <Textarea
                id="msgBody"
                rows={4}
                maxLength={2000}
                placeholder="Write candidly and respectfully..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </div>

            {/* Spam Check */}
            {challenge.mode === "math" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-4 py-3">
                <Label htmlFor="spamCheck" className="text-xs font-semibold">
                  {challenge.prompt}
                </Label>
                <Input
                  id="spamCheck"
                  inputMode="numeric"
                  placeholder="Answer"
                  value={challengeAnswer}
                  onChange={(e) => setChallengeAnswer(e.target.value)}
                  className="h-8 w-24 bg-card text-center font-ui text-sm font-bold"
                  required
                />
              </div>
            )}

            {challenge.mode === "turnstile" && challenge.turnstileSiteKey && (
              <TurnstileWidget
                siteKey={challenge.turnstileSiteKey}
                onToken={setTurnstileToken}
                resetNonce={turnstileNonce}
              />
            )}

            <Button
              type="submit"
              size="xl"
              className="w-full"
              disabled={
                sending || !body.trim() || (challenge.mode === "turnstile" && !turnstileToken)
              }
            >
              <Send className="size-4" />
              {sending
                ? "Sending securely..."
                : link.type === "group_feed"
                  ? "Post to Q&A Feed"
                  : "Send Message"}
            </Button>

            {/* Plain-language Anonymity Guarantee */}
            <div className="rounded-xl bg-secondary/45 p-3 text-center font-ui text-[11px] leading-relaxed text-muted-foreground">
              <strong className="text-foreground">Anonymity guarantee:</strong> No account needed.
              Tellio never logs raw IP addresses, phone models, or location hints on messages, and
              there is no paid "reveal" feature.{" "}
              <Link to="/anonymity" className="font-semibold underline">
                See what is logged
              </Link>{" "}
              •{" "}
              <Link to="/terms" className="underline">
                Guidelines
              </Link>
            </div>
          </form>
        )}

        {/* Curated Published Feed */}
        {link.type === "group_feed" && link.feedVisibility === "curated" && (
          <section className="mt-10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold tracking-wider text-muted-foreground uppercase">
                Curated Q&A Stream ({publishedFeed.length})
              </h2>
              <span className="text-xs text-muted-foreground">
                Selected by {data.ownerDisplayName}
              </span>
            </div>

            {publishedFeed.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                No published questions yet — be the first to ask above!
              </div>
            ) : (
              <div className="space-y-3">
                {publishedFeed.map((item) => {
                  const isOwnerReply = item.senderType !== "respondent";
                  return (
                    <div
                      key={item.id}
                      className={
                        isOwnerReply
                          ? "ml-6 rounded-2xl border border-brand-teal/35 bg-accent/40 p-4"
                          : "rounded-2xl border border-border bg-card p-4 shadow-2xs"
                      }
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-foreground">
                          {item.senderLabel}
                          {isOwnerReply && (
                            <Badge className="ml-2 bg-primary px-1.5 py-0 text-[10px] text-primary-foreground">
                              Host Reply
                            </Badge>
                          )}
                        </span>
                        <div className="flex items-center gap-2 font-ui text-[11px] text-muted-foreground">
                          {item.pinned && <Pin className="size-3 text-brand-teal-deep" />}
                          <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed">{item.body}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
