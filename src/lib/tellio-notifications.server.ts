export interface NotificationEventPayload {
  recipientEmail?: string;
  recipientName: string;
  linkTitle: string;
  deepLinkPath: string;
  showPreview?: boolean;
  previewSnippet?: string;
  isUrgentEscalation?: boolean;
  escalationRuleName?: string;
}

export async function dispatchOwnerNotification(payload: NotificationEventPayload): Promise<{
  sentEmail: boolean;
  channel: "resend" | "in_app_only";
}> {
  const resendKey = process.env["RESEND_API_KEY"]?.trim();
  const fromAddress = process.env["EMAIL_FROM"]?.trim() || "Tellio <notifications@mitellio.com>";
  const vercelProd = process.env["VERCEL_PROJECT_PRODUCTION_URL"]
    ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
    : "";
  const baseUrl = (process.env["APP_BASE_URL"] || vercelProd || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );

  if (!resendKey || !payload.recipientEmail) {
    return { sentEmail: false, channel: "in_app_only" };
  }

  const subject = payload.isUrgentEscalation
    ? `[Urgent Escalation: ${payload.escalationRuleName ?? "Alert"}] New message on ${payload.linkTitle}`
    : `New message on "${payload.linkTitle}" — Tellio`;

  const targetUrl = `${baseUrl}${payload.deepLinkPath}`;
  const previewBlock =
    payload.showPreview && payload.previewSnippet
      ? `<p style="padding:12px 16px;background:#0d1c21;border-left:3px solid #00C7B7;color:#e4f1ef;border-radius:6px;">${escapeHtml(payload.previewSnippet.slice(0, 180))}</p>`
      : `<p style="color:#647477;font-size:14px;">Message previews are off by default to protect privacy. Open your Tellio inbox to read and reply.</p>`;

  const html = `
    <div style="font-family:'Plus Jakarta Sans',system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#071114;color:#F5F8F7;border-radius:16px;">
      <p style="color:#00C7B7;font-weight:700;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;margin:0 0 8px;">TELLIO</p>
      <h2 style="margin:0 0 12px;font-size:20px;">Hi ${escapeHtml(payload.recipientName)}, you have a new message</h2>
      <p style="margin:0 0 16px;color:#b8c7c9;font-size:15px;">Link: <strong>${escapeHtml(payload.linkTitle)}</strong></p>
      ${previewBlock}
      <div style="margin-top:24px;">
        <a href="${escapeHtml(targetUrl)}" style="display:inline-block;padding:12px 20px;background:#00C7B7;color:#071114;font-weight:700;text-decoration:none;border-radius:10px;">Open in Tellio</a>
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [payload.recipientEmail],
        subject,
        html,
      }),
    });
    return { sentEmail: res.ok, channel: "resend" };
  } catch {
    return { sentEmail: false, channel: "in_app_only" };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
}

export async function sendWebPush(
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: WebPushPayload,
): Promise<"sent" | "gone" | "failed" | "unconfigured"> {
  const publicKey = process.env["VITE_VAPID_PUBLIC_KEY"]?.trim();
  const privateKey = process.env["VAPID_PRIVATE_KEY"]?.trim();
  if (!publicKey || !privateKey) return "unconfigured";

  try {
    const mod = await import("web-push");
    const webpush = (mod as unknown as { default?: typeof mod }).default ?? mod;
    webpush.setVapidDetails(
      process.env["VAPID_SUBJECT"]?.trim() || "mailto:notifications@mitellio.com",
      publicKey,
      privateKey,
    );
    await webpush.sendNotification(subscription, JSON.stringify(payload));
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}
