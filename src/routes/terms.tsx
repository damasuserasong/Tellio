import { createFileRoute } from "@tanstack/react-router";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms & Community Guidelines — Tellio" },
      {
        name: "description",
        content: "Acceptable use rules, age policy, and moderation standards on Tellio.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
          Erasong Technologies • Community Standards
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Terms of Service & Community Guidelines
        </h1>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-muted-foreground">
          <section>
            <h2 className="text-lg font-bold text-foreground">1. Purpose of Tellio</h2>
            <p className="mt-2">
              Tellio gives individuals, creators, and organizations a respectful space to receive
              questions, candid feedback, and two-way dialogue. Choosing anonymity is a tool for
              honesty — never a shield for abuse.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">2. Minimum Age Requirement</h2>
            <p className="mt-2">
              Tellio is not designed for children. Account owners must confirm during onboarding
              that they are at least 16 years old (or the applicable age of digital consent in their
              jurisdiction).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">3. Prohibited Content & Conduct</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                Bullying, targeted harassment, threats of violence, or encouragement of self-harm.
              </li>
              <li>Doxxing or sharing another person's private contact details without consent.</li>
              <li>Child sexual exploitation or abuse material or any unlawful activity.</li>
              <li>
                Automated bot flooding, impersonation under Real Name mode, or phishing links.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">
              4. Layered Moderation & Enforcement
            </h2>
            <p className="mt-2">
              Every link includes rate limits, spam verification, keyword filters, sender blocking,
              and abuse reporting. Owners can switch links to Approval-First or Named-Only mode at
              any time. Reported messages preserve a text snapshot for platform moderators, who may
              block abusive device hashes or suspend links that violate these guidelines.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-foreground">5. Official Reporting Disclaimer</h2>
            <p className="mt-2">
              Tellio Business workspaces help organizations listen and respond, but they do not
              replace statutory workplace grievance procedures, campus title/safeguarding offices,
              or emergency law-enforcement reporting.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
