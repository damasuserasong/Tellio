import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import { handlePaystackWebhook, handleStripeWebhook } from "@/lib/tellio-billing.server";
import { getViewerState, registerOrSignInAccount } from "@/lib/tellio-store.server";

describe("Tellio production hardening, webhooks, and fail-closed guards", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("verifies Paystack HMAC-SHA512 webhook signatures and upgrades user plans", async () => {
    process.env["PAYSTACK_SECRET_KEY"] = "sk_test_paystack_secret_key";

    const demo = await registerOrSignInAccount({
      mode: "demo",
      email: "founder@mitellio.com",
    });

    const payload = JSON.stringify({
      event: "charge.success",
      data: {
        reference: "ps_ref_12345",
        metadata: { userId: demo.userId, plan: "pro" },
      },
    });

    const badRes = await handlePaystackWebhook(
      new Request("http://localhost:3000/api/webhooks/paystack", {
        method: "POST",
        headers: { "x-paystack-signature": "forged_signature" },
        body: payload,
      }),
    );
    expect(badRes.status).toBe(401);

    const validSig = createHmac("sha512", "sk_test_paystack_secret_key")
      .update(payload)
      .digest("hex");
    const goodRes = await handlePaystackWebhook(
      new Request("http://localhost:3000/api/webhooks/paystack", {
        method: "POST",
        headers: { "x-paystack-signature": validSig },
        body: payload,
      }),
    );
    expect(goodRes.status).toBe(200);

    const viewer = await getViewerState(new Headers({ "x-tellio-session": demo.sessionToken }));
    expect(viewer?.profile.plan).toBe("pro");
  });

  it("verifies Stripe timestamped HMAC-SHA256 webhook signatures and handles cancellations", async () => {
    process.env["STRIPE_WEBHOOK_SECRET"] = "whsec_test_stripe_secret";

    const demo = await registerOrSignInAccount({
      mode: "demo",
      email: "founder@mitellio.com",
    });

    const nowSec = Math.floor(Date.now() / 1000);
    const completedPayload = JSON.stringify({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          subscription: "sub_test_1",
          metadata: { userId: demo.userId, plan: "business" },
        },
      },
    });

    const staleRes = await handleStripeWebhook(
      new Request("http://localhost:3000/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": `t=${nowSec - 900},v1=deadbeef` },
        body: completedPayload,
      }),
    );
    expect(staleRes.status).toBe(400);

    const validStripeSig = createHmac("sha256", "whsec_test_stripe_secret")
      .update(`${nowSec}.${completedPayload}`)
      .digest("hex");

    const okRes = await handleStripeWebhook(
      new Request("http://localhost:3000/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": `t=${nowSec},v1=${validStripeSig}` },
        body: completedPayload,
      }),
    );
    expect(okRes.status).toBe(200);

    const upgradedViewer = await getViewerState(
      new Headers({ "x-tellio-session": demo.sessionToken }),
    );
    expect(upgradedViewer?.profile.plan).toBe("business");

    // Subscription cancel downgrades back to free
    const cancelPayload = JSON.stringify({
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_test_1",
          metadata: { userId: demo.userId },
        },
      },
    });
    const cancelSig = createHmac("sha256", "whsec_test_stripe_secret")
      .update(`${nowSec}.${cancelPayload}`)
      .digest("hex");

    const cancelRes = await handleStripeWebhook(
      new Request("http://localhost:3000/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": `t=${nowSec},v1=${cancelSig}` },
        body: cancelPayload,
      }),
    );
    expect(cancelRes.status).toBe(200);

    const canceledViewer = await getViewerState(
      new Headers({ "x-tellio-session": demo.sessionToken }),
    );
    expect(canceledViewer?.profile.plan).toBe("free");
  });

  it("blocks demo logins and unconfigured local JSON store in production", async () => {
    process.env["NODE_ENV"] = "production";
    delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    delete process.env["TELLIO_ALLOW_LOCAL_STORE"];

    await expect(
      registerOrSignInAccount({ mode: "demo", email: "founder@mitellio.com" }),
    ).rejects.toThrow(/not available in production/i);

    await expect(
      registerOrSignInAccount({
        mode: "signin",
        email: "founder@mitellio.com",
        password: "password123",
      }),
    ).rejects.toThrow(/SUPABASE_SERVICE_ROLE_KEY/i);
  });

  it("blocks local JSON authSession fallback when Supabase backend is active", async () => {
    process.env["SUPABASE_URL"] = "https://example.supabase.co";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "sb_secret_test_service_role_key_12345";

    await expect(
      registerOrSignInAccount({
        mode: "signin",
        email: "owner@mitellio.com",
        password: "password123",
      }),
    ).rejects.toThrow(/VITE_SUPABASE_URL/i);
  });
});
