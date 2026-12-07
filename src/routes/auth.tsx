import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, Sparkles } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseClientConfigured, supabase } from "@/integrations/supabase/client";
import { authSessionFn, getViewerFn } from "@/lib/tellio-api";
import {
  extractAuthCallbackErrorFromUrl,
  saveLocalSessionToken,
  waitForPendingSupabaseUrlAuth,
} from "@/lib/tellio-client-auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in or Create Account — Tellio" },
      {
        name: "description",
        content: "Sign in to manage your Tellio links, inbox, and Business workspace.",
      },
    ],
  }),
  component: AuthPage,
});

type AuthTab = "signin" | "signup" | "otp" | "reset";

function detectInitialTab(): AuthTab {
  if (typeof window === "undefined") return "signin";
  const search = new URLSearchParams(window.location.search);
  const requested = search.get("mode");
  if (requested === "reset" || window.location.hash.includes("type=recovery")) {
    return "reset";
  }
  if (requested === "signup") return "signup";
  if (requested === "otp") return "otp";
  return "signin";
}

function AuthPage() {
  const navigate = useNavigate();
  const supabaseReady = isSupabaseClientConfigured();

  const [mode, setMode] = React.useState<AuthTab>(detectInitialTab);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmNewPassword, setConfirmNewPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [displayName, setDisplayName] = React.useState("");
  const [otpSent, setOtpSent] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const routeAfterSupabaseSession = React.useCallback(async () => {
    const viewer = await getViewerFn();
    if (!viewer) {
      throw new Error("Could not verify your Tellio session. Please try signing in again.");
    }
    await navigate({ to: !viewer.profile.handle ? "/onboarding" : "/app/inbox" });
  }, [navigate]);

  React.useEffect(() => {
    const initialTab = detectInitialTab();
    setMode(initialTab);

    const callbackErr = extractAuthCallbackErrorFromUrl();
    if (callbackErr) {
      toast.error(callbackErr);
    }

    let unsub: (() => void) | undefined;
    if (supabaseReady) {
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") {
          setMode("reset");
        }
      });
      unsub = () => data.subscription.unsubscribe();
    }

    if (initialTab !== "reset") {
      void (async () => {
        await waitForPendingSupabaseUrlAuth();
        if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
          setMode("reset");
          return;
        }
        try {
          const viewer = await getViewerFn();
          if (viewer) {
            await navigate({ to: !viewer.profile.handle ? "/onboarding" : "/app/inbox" });
          }
        } catch {
          // Remain on /auth when unauthenticated
        }
      })();
    }

    return () => unsub?.();
  }, [navigate, supabaseReady]);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (supabaseReady) {
        if (mode === "signup") {
          const { data, error } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              data: { full_name: displayName.trim() },
              emailRedirectTo: `${window.location.origin}/onboarding`,
            },
          });
          if (error) throw error;

          if (
            data.user &&
            Array.isArray(data.user.identities) &&
            data.user.identities.length === 0
          ) {
            setMode("signin");
            toast.error(
              "An account with this email already exists. Please sign in or reset your password.",
            );
            return;
          }

          if (data.session) {
            toast.success("Account created! Let's set up your profile.");
            await routeAfterSupabaseSession();
          } else {
            toast.success(
              "Check your email inbox and click the confirmation link to activate your Tellio account.",
            );
            setMode("signin");
          }
          return;
        }

        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        toast.success("Welcome back to Tellio.");
        await routeAfterSupabaseSession();
        return;
      }

      const res = await authSessionFn({
        data: {
          mode: mode === "signup" ? "signup" : "signin",
          email: cleanEmail,
          password,
          displayName: mode === "signup" ? displayName : undefined,
        },
      });
      saveLocalSessionToken(res.sessionToken);
      toast.success(
        mode === "signup"
          ? "Account created! Let's set up your profile."
          : "Welcome back to Tellio.",
      );
      await navigate({ to: res.needsOnboarding ? "/onboarding" : "/app/inbox" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseReady) return;
    if (password.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (password !== confirmNewPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await waitForPendingSupabaseUrlAuth();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Your password has been updated.");
      await routeAfterSupabaseSession();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Password reset link expired or invalid. Request a new reset link.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseReady) {
      toast.error("Email one-time codes require Supabase Auth.");
      return;
    }
    setSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!otpSent) {
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            emailRedirectTo: `${window.location.origin}/app/inbox`,
          },
        });
        if (error) throw error;
        setOtpSent(true);
        toast.success("Sent a one-time code and magic link to your email.");
      } else {
        const { error } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: otpCode.trim(),
          type: "email",
        });
        if (error) throw error;
        toast.success("Signed in!");
        await routeAfterSupabaseSession();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "One-time code sign-in failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      toast.error("Enter your email address above first, then click Forgot password.");
      return;
    }
    if (!supabaseReady) {
      toast.error("Password reset emails require Supabase Auth.");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/auth?mode=reset`,
      });
      if (error) {
        toast.error(error.message);
      } else {
        toast.success("Password reset link sent — check your email inbox.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleOAuth() {
    if (!supabaseReady) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/app/inbox` },
    });
    if (error) toast.error(error.message);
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
          <h1 className="text-3xl leading-tight font-extrabold text-surface-dark-foreground">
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

          {mode === "reset" ? (
            <form
              onSubmit={handleResetPasswordSubmit}
              className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs"
            >
              <div>
                <h2 className="text-xl font-extrabold">Set a new password</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choose a strong password of at least 6 characters for your Tellio account.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="newPassword">New password</Label>
                <div className="relative">
                  <Input
                    id="newPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-2.5 right-3 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmNewPassword">Confirm new password</Label>
                <Input
                  id="confirmNewPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  minLength={6}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" size="xl" className="w-full" disabled={submitting}>
                {submitting ? "Updating password..." : "Save Password & Continue"}
                <ArrowRight className="size-4" />
              </Button>

              <button
                type="button"
                onClick={() => setMode("signin")}
                className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <>
              <div
                className={
                  supabaseReady
                    ? "grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
                    : "grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
                }
              >
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className={
                    mode === "signin"
                      ? "rounded-lg bg-card py-2 text-xs font-bold text-foreground shadow-xs sm:text-sm"
                      : "rounded-lg py-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:text-sm"
                  }
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className={
                    mode === "signup"
                      ? "rounded-lg bg-card py-2 text-xs font-bold text-foreground shadow-xs sm:text-sm"
                      : "rounded-lg py-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:text-sm"
                  }
                >
                  Create Account
                </button>
                {supabaseReady && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("otp");
                      setOtpSent(false);
                    }}
                    className={
                      mode === "otp"
                        ? "rounded-lg bg-card py-2 text-xs font-bold text-foreground shadow-xs sm:text-sm"
                        : "rounded-lg py-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:text-sm"
                    }
                  >
                    One-Time Code
                  </button>
                )}
              </div>

              {mode === "otp" ? (
                <form onSubmit={handleOtpSubmit} className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="otpEmail">Email address</Label>
                    <Input
                      id="otpEmail"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={otpSent}
                      required
                    />
                  </div>

                  {otpSent && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="otpToken">One-time verification code</Label>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setOtpCode("");
                          }}
                          className="text-xs font-medium text-brand-teal-deep hover:underline"
                        >
                          Change email
                        </button>
                      </div>
                      <Input
                        id="otpToken"
                        inputMode="numeric"
                        placeholder="6-digit code from email"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="font-ui tracking-widest"
                        required
                      />
                    </div>
                  )}

                  <Button type="submit" size="xl" className="w-full" disabled={submitting}>
                    {otpSent ? <KeyRound className="size-4" /> : <Mail className="size-4" />}
                    {submitting
                      ? "Please wait..."
                      : otpSent
                        ? "Verify Code & Sign In"
                        : "Send One-Time Code"}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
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
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      {mode === "signin" && supabaseReady && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleForgotPassword()}
                          className="text-xs font-medium text-brand-teal-deep hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        placeholder="At least 6 characters"
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-10"
                        required
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute top-2.5 right-3 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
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
              )}

              {supabaseReady && (
                <div className="mt-4">
                  <Button
                    type="button"
                    variant="google"
                    size="lg"
                    className="w-full"
                    onClick={() => void handleGoogleOAuth()}
                  >
                    Continue with Google
                  </Button>
                </div>
              )}

              {import.meta.env.DEV && !supabaseReady && (
                <>
                  <div className="relative my-7">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-background px-3 font-medium text-muted-foreground">
                        Local Dev Evaluation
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
                </>
              )}
            </>
          )}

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
