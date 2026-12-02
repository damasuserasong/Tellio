import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Lock, RefreshCw, Send, ShieldCheck, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { TellioLogo } from "@/components/brand/TellioLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteRespondentMessageFn,
  getPrivateThreadFn,
  replyPrivateThreadFn,
} from "@/lib/tellio-api";
import { useRealtimeRefresh } from "@/lib/use-realtime-refresh";

export const Route = createFileRoute("/t/$secret")({
  loader: async ({ params }) => {
    return getPrivateThreadFn({ data: { token: params.secret, lookupBy: "secret" } });
  },
  head: () => ({
    meta: [
      { title: "Private Conversation — Tellio" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PrivateThreadSecretPage,
});

export function RespondentThreadConversation({
  thread,
  token,
  lookupBy,
  onRefresh,
}: {
  thread: NonNullable<Awaited<ReturnType<typeof getPrivateThreadFn>>>;
  token: string;
  lookupBy: "secret" | "recovery";
  onRefresh: () => Promise<void>;
}) {
  const [replyBody, setReplyBody] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const realtimeLive = useRealtimeRefresh(["messages", "threads"], () => {
    void onRefresh();
  });

  React.useEffect(() => {
    const interval = setInterval(
      () => {
        void onRefresh();
      },
      realtimeLive ? 30000 : 8000,
    );
    return () => clearInterval(interval);
  }, [onRefresh, realtimeLive]);

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyBody.trim()) return;
    setSending(true);
    try {
      await replyPrivateThreadFn({
        data: {
          token,
          lookupBy,
          body: replyBody,
          idempotencyKey: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        },
      });
      setReplyBody("");
      await onRefresh();
      toast.success("Reply sent");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send reply");
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteOwnMessage(messageId: string) {
    try {
      await deleteRespondentMessageFn({
        data: { token, lookupBy, messageId },
      });
      await onRefresh();
      toast.success("Message deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete message");
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold">{thread.ownerDisplayName}</h1>
              <Badge variant="secondary" className="text-[11px]">
                {thread.state === "pending"
                  ? "Awaiting Approval"
                  : thread.state === "closed"
                    ? "Closed"
                    : "Private Thread"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {thread.linkTitle} • You appear as{" "}
              <strong className="text-foreground">{thread.respondentLabel}</strong>
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void onRefresh()}>
            <RefreshCw className="size-3.5" />
            Sync
          </Button>
        </div>

        <div className="my-5 max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {thread.messages.map((m) => {
            const isMe = m.senderType === "respondent";
            return (
              <div key={m.id} className={isMe ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    isMe
                      ? "max-w-[85%] rounded-2xl rounded-br-sm bg-surface-dark px-4 py-3 text-surface-dark-foreground"
                      : "max-w-[85%] rounded-2xl rounded-bl-sm border border-brand-teal/35 bg-accent/55 px-4 py-3 text-foreground"
                  }
                >
                  <div className="flex items-center justify-between gap-4 text-[11px] opacity-80">
                    <span className="font-bold">{m.senderLabel}</span>
                    <div className="flex items-center gap-2 font-ui">
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {isMe && !m.deleted && (
                        <button
                          type="button"
                          title="Delete your message"
                          onClick={() => void handleDeleteOwnMessage(m.id)}
                          className="opacity-70 hover:opacity-100"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p
                    className={
                      m.deleted
                        ? "mt-1.5 text-sm italic opacity-60"
                        : "mt-1.5 text-sm leading-relaxed whitespace-pre-wrap"
                    }
                  >
                    {m.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {thread.state === "closed" ? (
          <div className="rounded-xl border border-border bg-secondary/40 p-4 text-center text-xs text-muted-foreground">
            This conversation has been closed and is no longer accepting new replies.
          </div>
        ) : (
          <form onSubmit={handleSendReply} className="space-y-3 border-t border-border pt-4">
            <Textarea
              rows={3}
              placeholder="Write a follow-up message (no account needed)..."
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              maxLength={2000}
              required
            />
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
                <Lock className="size-3 text-brand-teal-deep" />
                Zero account • End-to-end hashed thread pass
              </span>
              <Button type="submit" disabled={sending || !replyBody.trim()}>
                <Send className="size-4" />
                {sending ? "Sending..." : "Send Reply"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function PrivateThreadSecretPage() {
  const thread = Route.useLoaderData();
  const params = Route.useParams();
  const router = useRouter();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link to="/">
            <TellioLogo size="sm" />
          </Link>
          <Link
            to="/anonymity"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ShieldCheck className="size-3.5 text-brand-teal-deep" />
            Anonymity Statement
          </Link>
        </div>
      </header>

      {!thread ? (
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="text-xl font-extrabold">Private thread unreachable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This private thread link doesn't match an active conversation. Double-check the URL or
            try your <code className="font-ui">TL-XXXX-XXXX</code> recovery code.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild>
              <Link to="/recover">Enter Recovery Code</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">
                <ArrowLeft className="size-4" />
                Home
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <RespondentThreadConversation
          thread={thread}
          token={params.secret}
          lookupBy="secret"
          onRefresh={async () => {
            await router.invalidate();
          }}
        />
      )}
    </div>
  );
}
