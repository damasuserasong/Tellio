import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { type ReactNode } from "react";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { TellioLogo } from "@/components/brand/TellioLogo";
import { ThemeAndPwaProvider } from "@/components/pwa/ThemeAndPwaProvider";
import { getPublicAppOrigin } from "@/lib/tellio-client-auth";

function NotFoundComponent() {
  return (
    <div className="surface-hero flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-surface-dark-border bg-surface-dark-elevated/90 p-8 text-center shadow-xl">
        <div className="mb-6 flex justify-center">
          <TellioLogo tone="dark" size="md" />
        </div>
        <p className="text-xs font-bold tracking-widest text-brand-teal uppercase">
          404 • Not Found
        </p>
        <h1 className="mt-2 text-2xl font-bold text-surface-dark-foreground">
          This link or page doesn't exist
        </h1>
        <p className="mt-2 text-sm text-surface-dark-muted">
          Check the handle or link slug for typos, or head back to Tellio.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Back to Tellio
          </Link>
          <Link
            to="/recover"
            className="inline-flex items-center justify-center rounded-lg border border-surface-dark-border px-5 py-2.5 text-sm font-medium text-surface-dark-foreground transition-colors hover:bg-surface-dark"
          >
            Enter recovery code
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="surface-hero flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-surface-dark-border bg-surface-dark-elevated/90 p-8 text-center shadow-xl">
        <div className="mb-6 flex justify-center">
          <TellioLogo tone="dark" size="md" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-surface-dark-foreground">
          Something interrupted this page
        </h1>
        <p className="mt-2 text-sm text-surface-dark-muted">
          We couldn't finish loading that view. Try refreshing or return to the home screen.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-lg border border-surface-dark-border px-5 py-2.5 text-sm font-medium text-surface-dark-foreground transition-colors hover:bg-surface-dark"
          >
            Back to Tellio
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => {
    const origin = getPublicAppOrigin();
    const ogImageUrl = `${origin}/og-image.png`;
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { title: "Tellio — Your voice, your terms." },
        {
          name: "description",
          content:
            "Receive honest messages, run Q&A feeds, and collect organizational feedback on your terms — anonymous, chosen name, or real name.",
        },
        { name: "author", content: "Erasong Technologies" },
        { name: "theme-color", content: "#071114" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
        { name: "apple-mobile-web-app-title", content: "Tellio" },
        { property: "og:title", content: "Tellio — Your voice, your terms." },
        {
          property: "og:description",
          content:
            "Every voice deserves to be heard. Private threads, curated group feeds, and team feedback workspaces.",
        },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Tellio" },
        { property: "og:url", content: `${origin}/` },
        { property: "og:image", content: ogImageUrl },
        { property: "og:image:secure_url", content: ogImageUrl },
        { property: "og:image:type", content: "image/png" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        {
          property: "og:image:alt",
          content:
            "Tellio — Your voice, your terms. Anonymous, Chosen Name, or Real Name two-way conversations.",
        },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "Tellio — Your voice, your terms." },
        {
          name: "twitter:description",
          content:
            "Receive honest messages, run Q&A feeds, and collect organizational feedback on your terms.",
        },
        { name: "twitter:image", content: ogImageUrl },
        {
          name: "twitter:image:alt",
          content: "Tellio — Your voice, your terms.",
        },
      ],
      links: [
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
        },
        { rel: "stylesheet", href: appCss },
        { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
        { rel: "icon", href: "/favicon.png", type: "image/png" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/manifest.webmanifest" },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-background text-foreground antialiased"
      >
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeAndPwaProvider>
        <Outlet />
        <Toaster richColors position="top-center" />
      </ThemeAndPwaProvider>
    </QueryClientProvider>
  );
}
