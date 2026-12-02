import { createFileRoute } from "@tanstack/react-router";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import { getPublicLegalDocFn } from "@/lib/tellio-api";

export const Route = createFileRoute("/terms")({
  loader: () => getPublicLegalDocFn({ data: { slug: "terms" } }),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.doc.title ?? "Terms & Community Guidelines"} — Tellio` },
      {
        name: "description",
        content:
          loaderData?.doc.subtitle ??
          "Acceptable use rules, age policy, and moderation standards on Tellio.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  const { doc } = Route.useLoaderData();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-xs font-bold tracking-widest text-brand-teal-deep uppercase">
          Erasong Technologies • Version {doc.version} • Effective {doc.effective_date}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{doc.title}</h1>
        {doc.subtitle && <p className="mt-3 text-sm text-muted-foreground">{doc.subtitle}</p>}

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-muted-foreground">
          {doc.sections.map((section, idx) => (
            <section key={idx}>
              <h2 className="text-lg font-bold text-foreground">{section.heading}</h2>
              <p className="mt-2 whitespace-pre-line">{section.body}</p>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
