import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, Search } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPrivateThreadFn } from "@/lib/tellio-api";
import { RespondentThreadConversation } from "./t/$secret";

export const Route = createFileRoute("/recover")({
  head: () => ({
    meta: [
      { title: "Recover Private Conversation — Tellio" },
      {
        name: "description",
        content:
          "Enter your TL-XXXX-XXXX recovery code to read replies and continue your conversation.",
      },
    ],
  }),
  component: RecoverThreadPage,
});

function RecoverThreadPage() {
  const [code, setCode] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [loadedThread, setLoadedThread] =
    React.useState<Awaited<ReturnType<typeof getPrivateThreadFn>>>(null);

  async function fetchByCode(targetCode: string) {
    setLoading(true);
    try {
      const found = await getPrivateThreadFn({
        data: { token: targetCode, lookupBy: "recovery" },
      });
      if (!found) {
        toast.error("No private thread matched that recovery code.");
        return;
      }
      setLoadedThread(found);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Recovery lookup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {!loadedThread ? (
          <div className="mx-auto max-w-md px-4 py-16">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
              <div className="inline-flex size-11 items-center justify-center rounded-xl bg-accent text-brand-teal-deep">
                <KeyRound className="size-5" />
              </div>
              <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
                Return to your conversation
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Enter the recovery code shown when you sent your message to check for replies — with
                no account required.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchByCode(code);
                }}
                className="mt-6 space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="recoveryCode">Recovery code</Label>
                  <Input
                    id="recoveryCode"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="TL-XXXX-XXXX"
                    className="font-ui text-base font-bold tracking-wider uppercase"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  size="xl"
                  className="w-full"
                  disabled={loading || !code.trim()}
                >
                  <Search className="size-4" />
                  {loading ? "Checking..." : "Open Private Thread"}
                </Button>
              </form>

              <div className="mt-5 rounded-xl bg-secondary/45 p-3 font-ui text-xs text-muted-foreground">
                Want to preview how recovery works right away? Try sample code{" "}
                <button
                  type="button"
                  onClick={() => {
                    setCode("TL-DEMO-2026");
                    void fetchByCode("TL-DEMO-2026");
                  }}
                  className="font-bold text-brand-teal-deep underline"
                >
                  TL-DEMO-2026
                </button>
                .
              </div>
            </div>
          </div>
        ) : (
          <div>
            <div className="mx-auto max-w-2xl px-4 pt-6">
              <Button type="button" variant="ghost" size="sm" onClick={() => setLoadedThread(null)}>
                ← Enter a different code
              </Button>
            </div>
            <RespondentThreadConversation
              thread={loadedThread}
              token={code}
              lookupBy="recovery"
              onRefresh={async () => {
                const refreshed = await getPrivateThreadFn({
                  data: { token: code, lookupBy: "recovery" },
                });
                if (refreshed) setLoadedThread(refreshed);
              }}
            />
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
