import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authSessionFn } from "@/lib/tellio-api";
import { saveLocalSessionToken } from "@/lib/tellio-client-auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in or Create Account — Tellio" },
      { name: "description", content: "Sign in to manage your Tellio links, inbox, and Business workspace." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = React.useState<"signin" | "signup">("signup");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await authSessionFn({
        data: {
          mode,
          email,
          password,
          displayName: mode === "signup" ? displayName : undefined,
        },
      });
      saveLocalSessionToken(res.sessionToken);
      toast.success(mode === "signup" ? "Account created! Let's set up your profile." : "Welcome back to Tellio.");
      await navigate({ to: res.needsOnboarding ? "/onboarding" : "/app/inbox" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoWorkspace() {
    setSubmitting(true);
    try {
      const res = await authSessionFn({
        data: { mode: "demo", email: "founder@mitellio.com" },
      });
      saveLocalSessionToken(res.sessionToken);
      toast.success("Signed in as Ama Mensah (@ama + Erasong Campus Hub)");
      await navigate({ to: "/app/inbox" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load demo workspace");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="surface-hero hidden flex-col justify-between border-r border-surface-dark-border p-10 lg:col-span-5 lg:flex">
        <div>
          <Link to="/">
            <TellioLogo tone="dark" size="md" showTagline />
          </Link>
        </div>

        <div className="space-y-5">
          <p className="text-xs font-bold tracking-widest text-brand-teal uppercase">
            Accounts for owners & teams only
          </p>
          <h1 className="text-3xl font-extrabold leading-tight text-surface-dark-foreground">
            Create a space where people can tell you what truly matters.
          </h1>
          <p className="text-sm leading-relaxed text-surface-dark-muted">
            Respondents never need an account to message your link. Sign in here to claim your
            public handle, read and reply to threads, publish curated Q&As, or run a Business
            feedback workspace.
          </p>
        </div>

        <div className="rounded-xl border border-surface-dark-border bg-surface-dark-elevated/80 p-4 text-xs text-surface-dark-muted">
          <div className="flex items-center gap-2 font-semibold text-surface-dark-foreground">
            <Lock className="size-3.5 text-brand-teal" />
            Looking to open a private reply thread instead?
          </div>
          <p className="mt-1">
            You don't need an account.{" "}
            <Link to="/recover" className="font-semibold text-brand-teal underline">
              Enter your TL-XXXX-XXXX recovery code here.
            </Link>
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center px-4 py-12 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link to="/">
              <TellioLogo size="md" showTagline />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={
                mode === "signup"
                  ? "rounded-lg bg-card py-2 text-sm font-bold text-foreground shadow-xs"
                  : "rounded-lg py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
              }
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={
                mode === "signin"
                  ? "rounded-lg bg-card py-2 text-sm font-bold text-foreground shadow-xs"
                  : "rounded-lg py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
              }
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="displayName">Your public name</Label>
                <Input
                  id="displayName"
                  placeholder="e.g. Ama Mensah"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                placeholder="At least 6 characters"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" size="xl" className="w-full" disabled={submitting}>
              {submitting
                ? "Please wait..."
                : mode === "signup"
                  ? "Continue to Profile Setup"
                  : "Sign in to Inbox"}
              <ArrowRight className="size-4" />
            </Button>
          </form>

          <div className="relative my-7">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-3 font-medium text-muted-foreground">
                Instant Evaluation
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full font-semibold"
            disabled={submitting}
            onClick={() => void handleDemoWorkspace()}
          >
            <Sparkles className="size-4 text-brand-teal-deep" />
            Explore Seeded Workspace (@ama & Erasong Hub)
          </Button>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            By continuing, you agree to Tellio's{" "}
            <Link to="/terms" className="underline hover:text-foreground">
              Terms & Guidelines
            </Link>{" "}
            and{" "}
            <Link to="/privacy" className="underline hover:text-foreground">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
