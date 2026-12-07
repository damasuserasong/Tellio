import { createHmac, timingSafeEqual } from "node:crypto";

import type { BillingInterval } from "./tellio-cms-defaults";
import { getPlanPackageById } from "./tellio-cms.server";
import { setUserPlanFromBilling } from "./tellio-store.server";

export type BillingProvider = "paystack" | "stripe";

function appBaseUrl(): string {
  const vercelProd = process.env["VERCEL_PROJECT_PRODUCTION_URL"]
    ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
    : "";
  return (process.env["APP_BASE_URL"] || vercelProd || "http://localhost:3000").replace(/\/+$/, "");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function periodEndFromInterval(interval: BillingInterval): string {
  const days = interval === "yearly" ? 365 : 30;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function getConfiguredProviders(): { paystack: boolean; stripe: boolean } {
  return {
    paystack: Boolean(process.env["PAYSTACK_SECRET_KEY"]?.trim()),
    stripe: Boolean(process.env["STRIPE_SECRET_KEY"]?.trim()),
  };
}

export async function createCheckoutSession(params: {
  provider: BillingProvider;
  plan: string;
  interval?: BillingInterval | undefined;
  userId: string;
  email: string;
}): Promise<{ url: string }> {
  const interval: BillingInterval = params.interval === "yearly" ? "yearly" : "monthly";
  const pkg = await getPlanPackageById(params.plan);
  if (!pkg || pkg.id === "free") {
    throw new Error("Selected package is not a paid subscription tier.");
  }

  if (params.provider === "paystack") {
    const secret = process.env["PAYSTACK_SECRET_KEY"]?.trim();
    const cmsPesewas = interval === "yearly" ? pkg.price_ghs_yearly : pkg.price_ghs_monthly;
    const envFallback = Number(
      process.env[
        pkg.id === "pro" ? "PAYSTACK_PRO_AMOUNT_PESEWAS" : "PAYSTACK_BUSINESS_AMOUNT_PESEWAS"
      ],
    );
    const amount = cmsPesewas > 0 ? cmsPesewas : envFallback;

    if (!secret || !Number.isInteger(amount) || amount <= 0) {
      throw new Error("Paystack billing secret or GHS package price is not configured.");
    }

    const planCode = interval === "yearly" ? pkg.paystack_plan_yearly : pkg.paystack_plan_monthly;

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: params.email,
        amount,
        currency: "GHS",
        ...(planCode ? { plan: planCode } : {}),
        callback_url: `${appBaseUrl()}/app/settings?billing=return`,
        metadata: { userId: params.userId, plan: pkg.id, interval },
      }),
    });
    const json = (await res.json()) as { message?: string; data?: { authorization_url?: string } };
    const url = json.data?.authorization_url;
    if (!res.ok || !url) throw new Error(json.message || "Could not start Paystack checkout.");
    return { url };
  }

  const secret = process.env["STRIPE_SECRET_KEY"]?.trim();
  if (!secret) throw new Error("Stripe secret key is not configured.");

  const cmsPriceId = interval === "yearly" ? pkg.stripe_price_yearly : pkg.stripe_price_monthly;
  const envPriceId =
    process.env[pkg.id === "pro" ? "STRIPE_PRICE_PRO" : "STRIPE_PRICE_BUSINESS"]?.trim();
  const explicitPriceId = cmsPriceId || envPriceId;
  const usdCents = interval === "yearly" ? pkg.price_usd_yearly : pkg.price_usd_monthly;

  if (!explicitPriceId && usdCents <= 0) {
    throw new Error("Configure a USD package price in the Platform CMS or a Stripe Price ID.");
  }

  const form = new URLSearchParams();
  form.set("mode", "subscription");
  if (explicitPriceId) {
    form.set("line_items[0][price]", explicitPriceId);
  } else {
    form.set("line_items[0][price_data][currency]", "usd");
    form.set("line_items[0][price_data][unit_amount]", String(usdCents));
    form.set(
      "line_items[0][price_data][recurring][interval]",
      interval === "yearly" ? "year" : "month",
    );
    form.set("line_items[0][price_data][product_data][name]", `Tellio ${pkg.name}`);
  }
  form.set("line_items[0][quantity]", "1");
  form.set("customer_email", params.email);
  form.set("client_reference_id", params.userId);
  form.set("success_url", `${appBaseUrl()}/app/settings?billing=success`);
  form.set("cancel_url", `${appBaseUrl()}/app/settings?billing=cancelled`);
  form.set("metadata[userId]", params.userId);
  form.set("metadata[plan]", pkg.id);
  form.set("metadata[interval]", interval);
  form.set("subscription_data[metadata][userId]", params.userId);
  form.set("subscription_data[metadata][plan]", pkg.id);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  const json = (await res.json()) as { url?: string; error?: { message?: string } };
  if (!res.ok || !json.url) {
    throw new Error(json.error?.message || "Could not start Stripe checkout.");
  }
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
    data?: {
      reference?: string;
      metadata?: { userId?: string; plan?: string; interval?: BillingInterval };
    };
  };
  try {
    event = JSON.parse(raw) as typeof event;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event === "charge.success") {
    const userId = event.data?.metadata?.userId;
    const plan = event.data?.metadata?.plan;
    const interval = event.data?.metadata?.interval === "yearly" ? "yearly" : "monthly";
    if (userId && typeof plan === "string" && plan.length >= 2) {
      await setUserPlanFromBilling({
        userId,
        plan,
        provider: "paystack",
        providerRef: event.data?.reference ?? "",
        periodEnd: periodEndFromInterval(interval),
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

  if (
    event.type === "checkout.session.completed" &&
    userId &&
    typeof plan === "string" &&
    plan.length >= 2
  ) {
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
