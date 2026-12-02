import { Link, createFileRoute } from "@tanstack/react-router";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import { getPublicLegalDocFn } from "@/lib/tellio-api";

export const Route = createFileRoute("/privacy")({
  loader: () => getPublicLegalDocFn({ data: { slug: "privacy" } }),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.doc.title ?? "Privacy Policy"} — Tellio` },
      {
        name: "description",
        content:
          loaderData?.doc.subtitle ??
          "How Tellio handles owner, organization, and respondent data.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { doc } = Route.useLoaderData();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
          Erasong Technologies • Version {doc.version} • Effective {doc.effective_date}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{doc.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{doc.subtitle}</p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-muted-foreground">
          {doc.sections.map((section, idx) => (
            <section key={idx}>
              <h2 className="text-lg font-bold text-foreground">{section.heading}</h2>
              <p className="mt-2 whitespace-pre-line">{section.body}</p>
            </section>
          ))}
        </div>

        <p className="mt-8 text-xs text-muted-foreground">
          For technical details on one-way token hashing and non-unmasking guarantees, see our{" "}
          <Link to="/anonymity" className="font-semibold text-brand-teal-deep underline">
            Anonymity & Logging Statement
          </Link>
          .
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
