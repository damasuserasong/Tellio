import { Link } from "@tanstack/react-router";
import { Download, KeyRound, Moon, ShieldCheck, Sun } from "lucide-react";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { useThemeAndPwa } from "@/components/pwa/ThemeAndPwaProvider";
import { Button } from "@/components/ui/button";

export function SiteHeader({ darkHero = false }: { darkHero?: boolean }) {
  const { theme, toggleTheme, canInstallPwa, promptInstall } = useThemeAndPwa();

  return (
    <header
      className={
        darkHero
          ? "sticky top-0 z-40 border-b border-surface-dark-border/80 bg-surface-dark/90 backdrop-blur-md"
          : "sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md"
      }
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" aria-label="Tellio Home" className="focus:outline-none">
          <TellioLogo tone={darkHero ? "dark" : "auto"} size="sm" />
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          <Link
            to="/anonymity"
            className={
              darkHero
                ? "text-surface-dark-muted transition-colors hover:text-surface-dark-foreground"
                : "text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-brand-teal" />
              Anonymity Promise
            </span>
          </Link>
          <Link
            to="/$handle/$slug"
            params={{ handle: "ama", slug: "honest-notes" }}
            className={
              darkHero
                ? "text-surface-dark-muted transition-colors hover:text-surface-dark-foreground"
                : "text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            Live Sender Demo
          </Link>
          <Link
            to="/recover"
            className={
              darkHero
                ? "text-surface-dark-muted transition-colors hover:text-surface-dark-foreground"
                : "text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="size-3.5 text-brand-teal" />
              Recover Thread
            </span>
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          {canInstallPwa && (
            <Button
              type="button"
              variant={darkHero ? "outline-dark" : "outline"}
              size="sm"
              onClick={() => void promptInstall()}
              className="hidden sm:inline-flex"
            >
              <Download className="size-3.5" />
              Install App
            </Button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className={
              darkHero
                ? "inline-flex size-9 items-center justify-center rounded-lg border border-surface-dark-border text-surface-dark-muted transition-colors hover:bg-surface-dark-elevated hover:text-surface-dark-foreground"
                : "inline-flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            }
          >
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <Button asChild variant={darkHero ? "outline-dark" : "ghost"} size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
          <Button asChild size="sm" className="font-semibold">
            <Link to="/app/inbox">Open Inbox</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-surface-dark-border bg-surface-dark text-surface-dark-foreground">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <TellioLogo tone="dark" size="md" showTagline />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-surface-dark-muted">
              Every voice deserves to be heard. Built around telling, sharing, and communicating —
              with honest privacy guarantees and zero fake messages.
            </p>
            <p className="mt-4 text-xs text-surface-dark-muted">
              A product of{" "}
              <strong className="text-surface-dark-foreground">Erasong Technologies</strong> •
              mitellio.com
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold tracking-wider text-brand-teal uppercase">Platform</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-surface-dark-muted">
              <li>
                <Link to="/auth" className="hover:text-surface-dark-foreground">
                  Create your link
                </Link>
              </li>
              <li>
                <Link
                  to="/$handle/$slug"
                  params={{ handle: "ama", slug: "honest-notes" }}
                  className="hover:text-surface-dark-foreground"
                >
                  Private Thread Demo (@ama)
                </Link>
              </li>
              <li>
                <Link
                  to="/$handle/$slug"
                  params={{ handle: "ama", slug: "townhall-qa" }}
                  className="hover:text-surface-dark-foreground"
                >
                  Curated Q&A Feed Demo
                </Link>
              </li>
              <li>
                <Link
                  to="/$handle/$slug"
                  params={{ handle: "erasong-hub", slug: "front-desk" }}
                  className="hover:text-surface-dark-foreground"
                >
                  Business QR Feedback Demo
                </Link>
              </li>
              <li>
                <Link to="/recover" className="hover:text-surface-dark-foreground">
                  Enter Thread Recovery Code
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold tracking-wider text-brand-teal uppercase">
              Trust & Legal
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-surface-dark-muted">
              <li>
                <Link to="/anonymity" className="hover:text-surface-dark-foreground">
                  Anonymity & Logging Statement
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-surface-dark-foreground">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-surface-dark-foreground">
                  Terms & Community Guidelines
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
