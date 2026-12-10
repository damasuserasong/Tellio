import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Building2, MessageSquare, ShieldCheck, Users } from "lucide-react";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import { Badge } from "@/components/ui/badge";
import { getPublicProfileFn } from "@/lib/tellio-api";
import { getPublicAppOrigin } from "@/lib/tellio-client-auth";

export const Route = createFileRoute("/$handle/")({
  loader: async ({ params }) => {
    return getPublicProfileFn({ data: { handle: params.handle } });
  },
  head: ({ loaderData, params }) => {
    const origin = getPublicAppOrigin();
    const ogImageUrl = `${origin}/og-image.png`;
    const socialTitle = loaderData
      ? `Message ${loaderData.displayName} (@${loaderData.handle}) on Tellio`
      : `Message @${params.handle} on Tellio`;
    const socialDesc =
      loaderData?.bio ||
      `Send a message to @${params.handle} on Tellio — anonymous, chosen name, or real name.`;
    return {
      meta: [
        {
          title: loaderData
            ? `${loaderData.displayName} (@${loaderData.handle}) — Tellio`
            : `@${params.handle} — Tellio`,
        },
        { name: "description", content: socialDesc },
        { property: "og:title", content: socialTitle },
        { property: "og:description", content: socialDesc },
        { property: "og:url", content: `${origin}/${params.handle}` },
        { property: "og:image", content: ogImageUrl },
        { name: "twitter:title", content: socialTitle },
        { name: "twitter:description", content: socialDesc },
        { name: "twitter:image", content: ogImageUrl },
      ],
    };
  },
  component: PublicProfilePage,
});

function PublicProfilePage() {
  const profile = Route.useLoaderData();

  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center px-4 py-16 text-center">
          <h1 className="text-2xl font-extrabold">Profile not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No Tellio owner or organization has claimed this handle yet.
          </p>
          <Link
            to="/auth"
            className="mt-6 inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Claim this handle
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const initials = profile.displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-4">
            <div
              className="flex size-16 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold text-[#071114]"
              style={{ backgroundColor: profile.brandColor || "#00C7B7" }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight">{profile.displayName}</h1>
                <Badge variant="secondary" className="gap-1 text-xs">
                  {profile.ownerType === "organization" ? (
                    <>
                      <Building2 className="size-3" /> Organization
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-3 text-brand-teal-deep" /> Known Owner
                    </>
                  )}
                </Badge>
              </div>
              <p className="font-ui text-sm text-muted-foreground">@{profile.handle}</p>
              {profile.bio && (
                <p className="mt-3 text-sm leading-relaxed text-foreground/90">{profile.bio}</p>
              )}
            </div>
          </div>

          <div className="mt-8 space-y-3">
            <h2 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Active Conversation Links
            </h2>
            {profile.links.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No active links right now.
              </p>
            ) : (
              profile.links.map((link) => (
                <Link
                  key={link.id}
                  to="/$handle/$slug"
                  params={{ handle: profile.handle, slug: link.slug }}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-border bg-background p-4 transition-all hover:border-brand-teal hover:shadow-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {link.type === "group_feed" ? (
                        <Users className="size-4 text-brand-teal-deep" />
                      ) : (
                        <MessageSquare className="size-4 text-brand-teal-deep" />
                      )}
                      <span className="font-bold group-hover:text-brand-teal-deep">
                        {link.title}
                      </span>
                    </div>
                    {link.prompt && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">{link.prompt}</p>
                    )}
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-teal-deep" />
                </Link>
              ))
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
