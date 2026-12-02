import { Link, createFileRoute } from "@tanstack/react-router";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Tellio" },
      {
        name: "description",
        content: "How Tellio handles owner, organization, and respondent data.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
          Erasong Technologies • Effective November 2026
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This policy explains in plain language what data Tellio (mitellio.com) collects from
          account holders (owners and organization members) and from respondents.
        </p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-muted-foreground">
          <section>
            <h2 className="text-lg font-bold text-foreground">
              1. Account Holders (Owners & Teams)
            </h2>
            <p className="mt-2">
              Accounts exist solely for link owners and Business workspace members. When you sign
              up, we store your email address, password hash (when password login is used), public
              handle, display name, optional bio and avatar, notification preferences, and workspace
              role memberships.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">2. Respondents (Message Senders)</h2>
            <p className="mt-2">
              Respondents never create accounts. We store the text of your message, any structured
              form responses you submit, your chosen display mode (anonymous alias, chosen name, or
              self-declared real name), and a one-way SHA-256 hash of an{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-ui text-xs">HttpOnly</code>{" "}
              continuity cookie salted with the specific link ID. See our{" "}
              <Link to="/anonymity" className="font-semibold text-brand-teal-deep underline">
                Anonymity Statement
              </Link>{" "}
              for full technical details.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">
              3. Abuse Prevention & Short-Lived Rate Limits
            </h2>
            <p className="mt-2">
              To stop bot floods and harassment, public endpoints compute a daily-salted one-way
              hash bucket key for sliding-window rate limiting (pruned within 48 hours). Raw IP
              addresses and user-agent strings are never attached to message rows or shown to
              owners, organization admins, or CSV exports.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">
              4. Retention, Deletion & Tombstoning
            </h2>
            <p className="mt-2">
              Respondents with access to their private thread link or recovery code may delete their
              own messages at any time, immediately tombstoning the content. Business workspaces can
              configure workspace retention windows (default 365 days). Account holders can request
              full account and link deletion from Settings.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">
              5. Payments & Regulatory Compliance
            </h2>
            <p className="mt-2">
              Subscription payments for Pro and Business plans are processed directly by Paystack
              (cards and mobile money) or Stripe; Tellio stores no payment card numbers or mobile
              money PINs. Tellio operates in accordance with Ghana's Data Protection Act, 2012 (Act
              843) and applicable international data-minimization standards (GDPR). If served with a
              valid lawful order, Tellio can only disclose records that exist in the system.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
