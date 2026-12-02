import { createHmac, timingSafeEqual } from "node:crypto";

import { setUserPlanFromBilling } from "./tellio-store.server";

export type BillingProvider = "paystack" | "stripe";
export type PaidPlan = "pro" | "business";

const PAID_PLANS: readonly string[] = ["pro", "business"];

function isPaidPlan(value: unknown): value is PaidPlan {
  return typeof value === "string" && PAID_PLANS.includes(value);
}

function appBaseUrl(): string {
  return (process.env["APP_BASE_URL"] || "http://localhost:3000").replace(/\/+$/, "");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function thirtyDaysFromNow(): string {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
}

export function getConfiguredProviders(): { paystack: boolean; stripe: boolean } {
  return {
    paystack: Boolean(process.env["PAYSTACK_SECRET_KEY"]?.trim()),
    stripe: Boolean(process.env["STRIPE_SECRET_KEY"]?.trim()),
  };
}

export async function createCheckoutSession(params: {
  provider: BillingProvider;
  plan: PaidPlan;
  userId: string;
  email: string;
}): Promise<{ url: string }> {
  if (!isPaidPlan(params.plan)) throw new Error("Unknown plan.");

  if (params.provider === "paystack") {
    const secret = process.env["PAYSTACK_SECRET_KEY"]?.trim();
    const amount = Number(
      process.env[
        params.plan === "pro" ? "PAYSTACK_PRO_AMOUNT_PESEWAS" : "PAYSTACK_BUSINESS_AMOUNT_PESEWAS"
      ],
    );
    if (!secret || !Number.isInteger(amount) || amount <= 0) {
      throw new Error("Paystack billing is not configured for this plan.");
    }

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: params.email,
        amount,
        currency: "GHS",
        callback_url: `${appBaseUrl()}/app/settings?billing=return`,
        metadata: { userId: params.userId, plan: params.plan },
      }),
    });
    const json = (await res.json()) as { message?: string; data?: { authorization_url?: string } };
    const url = json.data?.authorization_url;
    if (!res.ok || !url) throw new Error(json.message || "Could not start Paystack checkout.");
    return { url };
  }

  const secret = process.env["STRIPE_SECRET_KEY"]?.trim();
  const price =
    process.env[params.plan === "pro" ? "STRIPE_PRICE_PRO" : "STRIPE_PRICE_BUSINESS"]?.trim();
  if (!secret || !price) throw new Error("Stripe billing is not configured for this plan.");

  const form = new URLSearchParams();
  form.set("mode", "subscription");
  form.set("line_items[0][price]", price);
  form.set("line_items[0][quantity]", "1");
  form.set("customer_email", params.email);
  form.set("client_reference_id", params.userId);
  form.set("success_url", `${appBaseUrl()}/app/settings?billing=success`);
  form.set("cancel_url", `${appBaseUrl()}/app/settings?billing=cancelled`);
  form.set("metadata[userId]", params.userId);
  form.set("metadata[plan]", params.plan);
  form.set("subscription_data[metadata][userId]", params.userId);
  form.set("subscription_data[metadata][plan]", params.plan);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  const json = (await res.json()) as { url?: string; error?: { message?: string } };
  if (!res.ok || !json.url)
    throw new Error(json.error?.message || "Could not start Stripe checkout.");
  return { url: json.url };
}

export async function handlePaystackWebhook(request: Request): Promise<Response> {
  const secret = process.env["PAYSTACK_SECRET_KEY"]?.trim();
  if (!secret) return new Response("Billing not configured", { status: 503 });

  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature") ?? "";
  const expected = createHmac("sha512", secret).update(raw).digest("hex");
  if (!safeEqual(signature, expected)) return new Response("Invalid signature", { status: 401 });

  let event: {
    event?: string;
    data?: { reference?: string; metadata?: { userId?: string; plan?: string } };
  };
  try {
    event = JSON.parse(raw) as typeof event;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event === "charge.success") {
    const userId = event.data?.metadata?.userId;
    const plan = event.data?.metadata?.plan;
    if (userId && isPaidPlan(plan)) {
      await setUserPlanFromBilling({
        userId,
        plan,
        provider: "paystack",
        providerRef: event.data?.reference ?? "",
        periodEnd: thirtyDaysFromNow(),
      });
    }
  }

  return new Response("ok", { status: 200 });
}

export async function handleStripeWebhook(request: Request): Promise<Response> {
  const secret = process.env["STRIPE_WEBHOOK_SECRET"]?.trim();
  if (!secret) return new Response("Billing not configured", { status: 503 });

  const raw = await request.text();
  const header = request.headers.get("stripe-signature") ?? "";
  const parts = header.split(",").map((part) => part.trim().split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value ?? "");

  if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    return new Response("Stale or missing timestamp", { status: 400 });
  }
  const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  if (!signatures.some((candidate) => safeEqual(candidate, expected))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: {
    type?: string;
    data?: {
      object?: {
        id?: string;
        subscription?: string;
        metadata?: { userId?: string; plan?: string };
      };
    };
  };
  try {
    event = JSON.parse(raw) as typeof event;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  const object = event.data?.object;
  const userId = object?.metadata?.userId;
  const plan = object?.metadata?.plan;

  if (event.type === "checkout.session.completed" && userId && isPaidPlan(plan)) {
    await setUserPlanFromBilling({
      userId,
      plan,
      provider: "stripe",
      providerRef: object?.subscription ?? object?.id ?? "",
      periodEnd: null,
    });
  } else if (event.type === "customer.subscription.deleted" && userId) {
    await setUserPlanFromBilling({
      userId,
      plan: "free",
      provider: "stripe",
      providerRef: object?.id ?? "",
      periodEnd: null,
    });
  }

  return new Response("ok", { status: 200 });
}
