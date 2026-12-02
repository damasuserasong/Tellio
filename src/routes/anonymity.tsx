import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, HeartHandshake, ShieldCheck, XCircle } from "lucide-react";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import { Button } from "@/components/ui/button";
import { getPublicLegalDocFn } from "@/lib/tellio-api";

export const Route = createFileRoute("/anonymity")({
  loader: () => getPublicLegalDocFn({ data: { slug: "anonymity" } }),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.doc.title ?? "Anonymity & Logging Statement"} — Tellio` },
      {
        name: "description",
        content:
          loaderData?.doc.subtitle ??
          "Plain-language breakdown of how Tellio protects respondent identity, what is stored, and what is never logged.",
      },
    ],
  }),
  component: AnonymityPage,
});

function AnonymityPage() {
  const { doc, helplines } = Route.useLoaderData();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:py-16">
        <div className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-bold text-foreground">
          <ShieldCheck className="size-4 text-brand-teal-deep" />
          Trust by Construction • v{doc.version} ({doc.effective_date})
        </div>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{doc.title}</h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">{doc.subtitle}</p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <CheckCircle2 className="size-5 text-brand-teal-deep" />
              What Tellio Stores
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>
                <strong className="text-foreground">Message body & timestamps:</strong> The text and
                any optional structured form answers you submit.
              </li>
              <li>
                <strong className="text-foreground">Your chosen display mode:</strong> Either an
                auto-generated alias (such as <em>Blue Fox</em>), your chosen pen name, or your
                self-declared real name.
              </li>
              <li>
                <strong className="text-foreground">Per-link SHA-256 device token hash:</strong> A
                random cookie value hashed together with that single link's ID so you keep the same
                alias on return visits without correlating you across different links or owners.
              </li>
              <li>
                <strong className="text-foreground">
                  Hashed thread secrets & rate-limit keys:
                </strong>{" "}
                One-way SHA-256 hashes of your private thread secret, recovery code, and short-lived
                rate-limit buckets.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <XCircle className="size-5 text-destructive" />
              What Tellio Never Logs on Messages
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>
                <strong className="text-foreground">No raw IP addresses:</strong> Network hints are
                hashed with a rotating daily salt solely for short-lived flood prevention and never
                stored on message or thread rows.
              </li>
              <li>
                <strong className="text-foreground">No device or browser fingerprinting:</strong> We
                never store phone model, OS version, screen size, battery state, or GPS/city
                location on respondent messages.
              </li>
              <li>
                <strong className="text-foreground">No paid "reveal" or sender hints:</strong>{" "}
                Tellio will never sell hints, carrier names, or location clues on any plan.
              </li>
              <li>
                <strong className="text-foreground">No system-generated fake messages:</strong>{" "}
                Every message in an owner's inbox was sent by a real human respondent.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 space-y-4">
          {doc.sections.map((section, idx) => (
            <section key={idx} className="rounded-2xl border border-border bg-secondary/40 p-6">
              <h2 className="text-lg font-bold">{section.heading}</h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <section className="mt-8 rounded-2xl border border-brand-teal/35 bg-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <HeartHandshake className="size-5 text-brand-teal-deep" />
            Safety, Crisis Support & Emergency Disclaimer
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Tellio is not a substitute for emergency services, workplace statutory whistleblowing
            channels, school safeguarding offices, or law enforcement. If you or someone you know is
            in immediate danger or experiencing thoughts of self-harm, please reach out directly:
          </p>
          <ul className="mt-4 space-y-1.5 font-ui text-xs text-muted-foreground">
            {helplines.map((h, idx) => (
              <li key={idx}>
                <strong className="text-foreground">
                  {h.region} ({h.label}):
                </strong>{" "}
                {h.url ? (
                  <a
                    href={h.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-brand-teal-deep underline"
                  >
                    {h.contact}
                  </a>
                ) : (
                  h.contact
                )}
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/$handle/$slug" params={{ handle: "ama", slug: "honest-notes" }}>
              Try Sending a Message
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/privacy">Read Full Privacy Policy</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
