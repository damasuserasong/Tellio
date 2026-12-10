import fs from "node:fs/promises";
import path from "node:path";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import {
  DEFAULT_LEGAL_DOCS,
  DEFAULT_PLATFORM_PLANS,
  DEFAULT_PLATFORM_PROMPTS,
  DEFAULT_PLATFORM_SETTINGS,
  findEntitlementsForPlan,
  type AdminAccountSummary,
  type AdminOrganizationSummary,
  type CrisisHelpline,
  type LegalDocRecord,
  type LegalDocSection,
  type PlanEntitlements,
  type PlanMarketingFeature,
  type PlanPackageRecord,
  type PlatformAuditEntry,
  type PlatformSettingsRecord,
  type PromptItemRecord,
} from "./tellio-cms-defaults";
import { normalizeSlug, parseKeywordInput } from "./tellio-rules";
import {
  adminApplyLocalAccountChange,
  getViewerState,
  isUsingSupabaseBackend,
  listLocalDirectoryForAdmin,
} from "./tellio-store.server";

interface LocalCmsState {
  plans: PlanPackageRecord[];
  settings: PlatformSettingsRecord;
  prompts: PromptItemRecord[];
  legalDocs: Record<"anonymity" | "privacy" | "terms", LegalDocRecord>;
  auditLogs: PlatformAuditEntry[];
}

const LOCAL_CMS_PATH = path.resolve(process.cwd(), ".data", "tellio-cms.json");
const PROTECTED_PLAN_IDS = new Set(["free", "pro", "business"]);

let cachedLocalCms: LocalCmsState | null = null;
let cmsWriteQueue: Promise<void> = Promise.resolve();
let catalogCache: {
  at: number;
  plans: PlanPackageRecord[];
  settings: PlatformSettingsRecord;
  prompts: PromptItemRecord[];
} | null = null;

const CACHE_TTL_MS = 10_000;

export function invalidatePlatformCmsCache(): void {
  catalogCache = null;
}

function cloneDefaultCmsState(): LocalCmsState {
  return structuredClone({
    plans: DEFAULT_PLATFORM_PLANS,
    settings: DEFAULT_PLATFORM_SETTINGS,
    prompts: DEFAULT_PLATFORM_PROMPTS,
    legalDocs: DEFAULT_LEGAL_DOCS,
    auditLogs: [
      {
        id: "cms-seed-audit-1",
        actor_user_id: null,
        actor_label: "System Seed",
        section: "packages",
        action: "cms.initialized",
        summary: "Seeded Personal, Pro, and Business Suite packages and platform defaults.",
        metadata: {},
        created_at: "2026-11-24T00:00:00.000Z",
      },
    ],
  });
}

async function readLocalCms(): Promise<LocalCmsState> {
  if (cachedLocalCms) return cachedLocalCms;
  try {
    const raw = await fs.readFile(LOCAL_CMS_PATH, "utf8");
    cachedLocalCms = JSON.parse(raw) as LocalCmsState;
    return cachedLocalCms;
  } catch {
    const seeded = cloneDefaultCmsState();
    cachedLocalCms = seeded;
    await persistLocalCms(seeded);
    return seeded;
  }
}

async function persistLocalCms(state: LocalCmsState): Promise<void> {
  cachedLocalCms = state;
  invalidatePlatformCmsCache();
  cmsWriteQueue = cmsWriteQueue.then(async () => {
    try {
      await fs.mkdir(path.dirname(LOCAL_CMS_PATH), { recursive: true });
      await fs.writeFile(LOCAL_CMS_PATH, JSON.stringify(state, null, 2), "utf8");
    } catch {
      // Read-only runtime fallback keeps in-memory state
    }
  });
  await cmsWriteQueue;
}

function normalizePlanRow(row: Record<string, unknown>, fallbackIdx = 0): PlanPackageRecord {
  const defaultMatch =
    DEFAULT_PLATFORM_PLANS.find((p) => p.id === row["id"]) ?? DEFAULT_PLATFORM_PLANS[0]!;
  return {
    id: String(row["id"] ?? "free"),
    name: String(row["name"] ?? defaultMatch.name),
    tagline: String(row["tagline"] ?? defaultMatch.tagline),
    badge_text: row["badge_text"] ? String(row["badge_text"]) : null,
    cta_label: String(row["cta_label"] ?? defaultMatch.cta_label),
    is_highlighted: Boolean(row["is_highlighted"]),
    is_public: row["is_public"] !== false,
    sort_order: typeof row["sort_order"] === "number" ? row["sort_order"] : fallbackIdx,
    price_ghs_monthly: Number(row["price_ghs_monthly"] ?? 0),
    price_ghs_yearly: Number(row["price_ghs_yearly"] ?? 0),
    price_usd_monthly: Number(row["price_usd_monthly"] ?? 0),
    price_usd_yearly: Number(row["price_usd_yearly"] ?? 0),
    paystack_plan_monthly: row["paystack_plan_monthly"]
      ? String(row["paystack_plan_monthly"])
      : null,
    paystack_plan_yearly: row["paystack_plan_yearly"] ? String(row["paystack_plan_yearly"]) : null,
    stripe_price_monthly: row["stripe_price_monthly"] ? String(row["stripe_price_monthly"]) : null,
    stripe_price_yearly: row["stripe_price_yearly"] ? String(row["stripe_price_yearly"]) : null,
    marketing_features: Array.isArray(row["marketing_features"])
      ? (row["marketing_features"] as PlanMarketingFeature[])
      : defaultMatch.marketing_features,
    entitlements: {
      ...defaultMatch.entitlements,
      ...((row["entitlements"] as Partial<PlanEntitlements> | null) ?? {}),
    },
    updated_at: String(row["updated_at"] ?? new Date().toISOString()),
  };
}

async function loadAllCmsCatalogInternal(): Promise<{
  plans: PlanPackageRecord[];
  settings: PlatformSettingsRecord;
  prompts: PromptItemRecord[];
}> {
  if (catalogCache && Date.now() - catalogCache.at < CACHE_TTL_MS) {
    return catalogCache;
  }

  if (isUsingSupabaseBackend()) {
    const [{ data: planRows }, { data: settingsRow }, { data: promptRows }] = await Promise.all([
      supabaseAdmin.from("platform_plans").select("*").order("sort_order", { ascending: true }),
      supabaseAdmin.from("platform_settings").select("*").eq("key", "singleton").maybeSingle(),
      supabaseAdmin.from("platform_prompts").select("*").order("sort_order", { ascending: true }),
    ]);

    const plans =
      planRows && planRows.length > 0
        ? planRows.map((r, i) => normalizePlanRow(r as unknown as Record<string, unknown>, i))
        : DEFAULT_PLATFORM_PLANS;

    const settings: PlatformSettingsRecord = settingsRow
      ? {
          ...DEFAULT_PLATFORM_SETTINGS,
          ...(settingsRow as unknown as Partial<PlatformSettingsRecord>),
          key: "singleton",
          helplines: Array.isArray(settingsRow.helplines)
            ? (settingsRow.helplines as unknown as CrisisHelpline[])
            : DEFAULT_PLATFORM_SETTINGS.helplines,
        }
      : DEFAULT_PLATFORM_SETTINGS;

    const prompts: PromptItemRecord[] =
      promptRows && promptRows.length > 0
        ? (promptRows as unknown as PromptItemRecord[])
        : DEFAULT_PLATFORM_PROMPTS;

    catalogCache = { at: Date.now(), plans, settings, prompts };
    return catalogCache;
  }

  const local = await readLocalCms();
  const sortedPlans = [...local.plans].sort((a, b) => a.sort_order - b.sort_order);
  const sortedPrompts = [...local.prompts].sort((a, b) => a.sort_order - b.sort_order);
  catalogCache = {
    at: Date.now(),
    plans: sortedPlans,
    settings: local.settings,
    prompts: sortedPrompts,
  };
  return catalogCache;
}

export async function getPublicPlatformCatalog() {
  const { plans, settings, prompts } = await loadAllCmsCatalogInternal();
  return {
    plans: plans.filter((p) => p.is_public),
    settings,
    prompts: prompts.filter((p) => p.active),
  };
}

export async function getPlanEntitlements(
  planId: string | null | undefined,
): Promise<PlanEntitlements> {
  const { plans } = await loadAllCmsCatalogInternal();
  return findEntitlementsForPlan(plans, planId);
}

export async function getPlanPackageById(planId: string): Promise<PlanPackageRecord | null> {
  const { plans } = await loadAllCmsCatalogInternal();
  return plans.find((p) => p.id === planId) ?? null;
}

export async function getPublicLegalDoc(slug: "anonymity" | "privacy" | "terms") {
  const { settings } = await loadAllCmsCatalogInternal();
  if (isUsingSupabaseBackend()) {
    const { data } = await supabaseAdmin
      .from("platform_legal_docs")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (data) {
      return {
        doc: {
          slug,
          title: data.title,
          subtitle: data.subtitle,
          version: data.version,
          effective_date: data.effective_date,
          sections: Array.isArray(data.sections)
            ? (data.sections as unknown as LegalDocSection[])
            : DEFAULT_LEGAL_DOCS[slug].sections,
          updated_at: data.updated_at,
        } satisfies LegalDocRecord,
        helplines: settings.helplines,
      };
    }
  } else {
    const local = await readLocalCms();
    return {
      doc: local.legalDocs[slug] ?? DEFAULT_LEGAL_DOCS[slug],
      helplines: settings.helplines,
    };
  }

  return { doc: DEFAULT_LEGAL_DOCS[slug], helplines: settings.helplines };
}

async function requirePlatformAdmin(headers: Headers) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  if (!viewer.roles.includes("admin")) {
    throw new Error(
      "Platform Administrator privileges are required for CMS and subscriber settings.",
    );
  }
  return viewer;
}

async function recordPlatformAudit(params: {
  actorUserId: string;
  actorLabel: string;
  section: string;
  action: string;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  const now = new Date().toISOString();
  if (isUsingSupabaseBackend()) {
    await supabaseAdmin.from("platform_audit_logs").insert({
      actor_user_id: params.actorUserId,
      actor_label: params.actorLabel,
      section: params.section,
      action: params.action,
      summary: params.summary,
      metadata: (params.metadata ?? {}) as Json,
    });
    return;
  }

  const local = await readLocalCms();
  local.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_user_id: params.actorUserId,
    actor_label: params.actorLabel,
    section: params.section,
    action: params.action,
    summary: params.summary,
    metadata: params.metadata ?? {},
    created_at: now,
  });
  local.auditLogs = local.auditLogs.slice(0, 100);
  await persistLocalCms(local);
}

export async function getAdminControlPlaneData(headers: Headers) {
  const viewer = await requirePlatformAdmin(headers);
  const { plans, settings, prompts } = await loadAllCmsCatalogInternal();

  let legalDocs: Record<"anonymity" | "privacy" | "terms", LegalDocRecord> = {
    ...DEFAULT_LEGAL_DOCS,
  };
  let auditLogs: PlatformAuditEntry[] = [];
  let accounts: AdminAccountSummary[] = [];
  let organizations: AdminOrganizationSummary[] = [];

  if (isUsingSupabaseBackend()) {
    const [
      { data: legalRows },
      { data: auditRows },
      { data: profilesRaw },
      { data: rolesRaw },
      { data: linksRaw },
      { data: orgsRaw },
      { data: memsRaw },
      { data: threadsRaw },
      { data: subsRaw },
      { data: authList },
    ] = await Promise.all([
      supabaseAdmin.from("platform_legal_docs").select("*"),
      supabaseAdmin
        .from("platform_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60),
      supabaseAdmin.from("profiles").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("user_roles").select("*"),
      supabaseAdmin.from("links").select("id, owner_id, organization_id"),
      supabaseAdmin.from("organizations").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("memberships").select("organization_id, user_id, role"),
      supabaseAdmin.from("threads").select("id, link_id"),
      supabaseAdmin.from("subscriptions").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.auth.admin.listUsers({ perPage: 500 }),
    ]);

    for (const row of legalRows ?? []) {
      const s = row.slug as "anonymity" | "privacy" | "terms";
      if (s in legalDocs) {
        legalDocs[s] = {
          slug: s,
          title: row.title,
          subtitle: row.subtitle,
          version: row.version,
          effective_date: row.effective_date,
          sections: Array.isArray(row.sections)
            ? (row.sections as unknown as LegalDocSection[])
            : DEFAULT_LEGAL_DOCS[s].sections,
          updated_at: row.updated_at,
        };
      }
    }

    auditLogs = (auditRows ?? []) as unknown as PlatformAuditEntry[];
    const emailById = new Map((authList?.users ?? []).map((u) => [u.id, u.email ?? ""]));
    const profById = new Map((profilesRaw ?? []).map((p) => [p.id, p]));

    accounts = (profilesRaw ?? []).map((p) => {
      const userRoles = (rolesRaw ?? []).filter((r) => r.user_id === p.id).map((r) => r.role);
      const latestSub = (subsRaw ?? []).find((s) => s.owner_user_id === p.id);
      return {
        userId: p.id,
        email: emailById.get(p.id) ?? "",
        handle: p.handle,
        displayName: p.display_name || "Owner",
        plan: p.plan || "free",
        roles: userRoles.length > 0 ? userRoles : ["user"],
        personalLinkCount: (linksRaw ?? []).filter((l) => l.owner_id === p.id && !l.organization_id)
          .length,
        organizationCount: (memsRaw ?? []).filter((m) => m.user_id === p.id).length,
        subscriptionProvider: latestSub?.provider ?? null,
        subscriptionStatus: latestSub?.status ?? null,
        createdAt: p.created_at,
      };
    });

    organizations = (orgsRaw ?? []).map((o) => {
      const oLinks = (linksRaw ?? []).filter((l) => l.organization_id === o.id);
      const oLinkIds = new Set(oLinks.map((l) => l.id));
      const creatorProf = profById.get(o.created_by);
      return {
        id: o.id,
        name: o.name,
        slug: o.slug,
        plan: o.plan,
        brandColor: o.brand_color,
        ownerName: creatorProf?.display_name ?? "Workspace Admin",
        ownerEmail: emailById.get(o.created_by) ?? "",
        memberCount: (memsRaw ?? []).filter((m) => m.organization_id === o.id).length,
        linkCount: oLinks.length,
        threadCount: (threadsRaw ?? []).filter((t) => oLinkIds.has(t.link_id)).length,
        createdAt: o.created_at,
      };
    });
  } else {
    const localCms = await readLocalCms();
    legalDocs = localCms.legalDocs;
    auditLogs = localCms.auditLogs;
    const directory = await listLocalDirectoryForAdmin();
    accounts = directory.accounts;
    organizations = directory.organizations;
  }

  return {
    viewer,
    plans,
    settings,
    prompts,
    legalDocs,
    accounts,
    organizations,
    kpis: {
      totalAccounts: accounts.length,
      freeAccounts: accounts.filter((a) => a.plan === "free").length,
      proAccounts: accounts.filter((a) => a.plan === "pro").length,
      businessAccounts: accounts.filter((a) => a.plan === "business").length,
      customPlanAccounts: accounts.filter((a) => !["free", "pro", "business"].includes(a.plan))
        .length,
      totalOrganizations: organizations.length,
    },
    auditLogs,
  };
}

export async function upsertPlatformPlan(
  headers: Headers,
  input: Omit<PlanPackageRecord, "updated_at">,
) {
  const viewer = await requirePlatformAdmin(headers);
  const cleanId = PROTECTED_PLAN_IDS.has(input.id)
    ? input.id
    : normalizeSlug(input.id || input.name);
  if (!cleanId || cleanId.length < 2) {
    throw new Error("Package slug ID must be at least 2 characters.");
  }

  const now = new Date().toISOString();
  const plan: PlanPackageRecord = {
    ...input,
    id: cleanId,
    name: input.name.trim() || cleanId,
    tagline: input.tagline.trim(),
    cta_label: input.cta_label.trim() || "Get started",
    price_ghs_monthly: Math.max(0, Math.round(input.price_ghs_monthly)),
    price_ghs_yearly: Math.max(0, Math.round(input.price_ghs_yearly)),
    price_usd_monthly: Math.max(0, Math.round(input.price_usd_monthly)),
    price_usd_yearly: Math.max(0, Math.round(input.price_usd_yearly)),
    entitlements: {
      ...input.entitlements,
      maxPersonalLinks: Math.max(1, Math.round(input.entitlements.maxPersonalLinks)),
      maxOrgMembers: Math.max(1, Math.round(input.entitlements.maxOrgMembers)),
      monthlyMessageCap:
        input.entitlements.monthlyMessageCap && input.entitlements.monthlyMessageCap > 0
          ? Math.round(input.entitlements.monthlyMessageCap)
          : null,
    },
    updated_at: now,
  };

  if (isUsingSupabaseBackend()) {
    const { error } = await supabaseAdmin.from("platform_plans").upsert({
      id: plan.id,
      name: plan.name,
      tagline: plan.tagline,
      badge_text: plan.badge_text,
      cta_label: plan.cta_label,
      is_highlighted: plan.is_highlighted,
      is_public: plan.is_public,
      sort_order: plan.sort_order,
      price_ghs_monthly: plan.price_ghs_monthly,
      price_ghs_yearly: plan.price_ghs_yearly,
      price_usd_monthly: plan.price_usd_monthly,
      price_usd_yearly: plan.price_usd_yearly,
      paystack_plan_monthly: plan.paystack_plan_monthly,
      paystack_plan_yearly: plan.paystack_plan_yearly,
      stripe_price_monthly: plan.stripe_price_monthly,
      stripe_price_yearly: plan.stripe_price_yearly,
      marketing_features: plan.marketing_features as unknown as Json,
      entitlements: plan.entitlements as unknown as Json,
      updated_at: now,
    });
    if (error) throw new Error(error.message);
    invalidatePlatformCmsCache();
  } else {
    const local = await readLocalCms();
    const idx = local.plans.findIndex((p) => p.id === plan.id);
    if (idx >= 0) {
      local.plans[idx] = plan;
    } else {
      local.plans.push(plan);
    }
    await persistLocalCms(local);
  }

  await recordPlatformAudit({
    actorUserId: viewer.userId,
    actorLabel: viewer.profile.display_name,
    section: "packages",
    action: "plan.saved",
    summary: `Updated package "${plan.name}" (${plan.id}): GHS ${plan.price_ghs_monthly / 100}/mo, max links ${plan.entitlements.maxPersonalLinks}.`,
    metadata: { planId: plan.id },
  });

  return plan;
}

export async function deleteCustomPlatformPlan(headers: Headers, planId: string) {
  const viewer = await requirePlatformAdmin(headers);
  if (PROTECTED_PLAN_IDS.has(planId)) {
    throw new Error(
      "Core tiers (free, pro, business) cannot be deleted — toggle Public off instead.",
    );
  }

  if (isUsingSupabaseBackend()) {
    await supabaseAdmin.from("platform_plans").delete().eq("id", planId);
    invalidatePlatformCmsCache();
  } else {
    const local = await readLocalCms();
    local.plans = local.plans.filter((p) => p.id !== planId);
    await persistLocalCms(local);
  }

  await recordPlatformAudit({
    actorUserId: viewer.userId,
    actorLabel: viewer.profile.display_name,
    section: "packages",
    action: "plan.deleted",
    summary: `Deleted custom package "${planId}".`,
  });
  return { ok: true };
}

export async function savePlatformSettings(
  headers: Headers,
  input: {
    announcement_enabled: boolean;
    announcement_text: string;
    announcement_link_label: string;
    announcement_link_url: string;
    hero_badge: string;
    hero_headline_prefix: string;
    hero_headline_accent: string;
    hero_subheadline: string;
    global_blocked_keywords_raw: string;
    rate_limit_ip_5m: number;
    rate_limit_device_5m: number;
    helplines: CrisisHelpline[];
  },
) {
  const viewer = await requirePlatformAdmin(headers);
  const now = new Date().toISOString();
  const next: PlatformSettingsRecord = {
    key: "singleton",
    announcement_enabled: input.announcement_enabled,
    announcement_text: input.announcement_text.trim().slice(0, 240),
    announcement_link_label: input.announcement_link_label.trim().slice(0, 60),
    announcement_link_url:
      input.announcement_link_url
        .trim()
        .replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, "")
        .slice(0, 200) || "/",
    hero_badge: input.hero_badge.trim().slice(0, 120) || DEFAULT_PLATFORM_SETTINGS.hero_badge,
    hero_headline_prefix:
      input.hero_headline_prefix.trim().slice(0, 80) ||
      DEFAULT_PLATFORM_SETTINGS.hero_headline_prefix,
    hero_headline_accent:
      input.hero_headline_accent.trim().slice(0, 80) ||
      DEFAULT_PLATFORM_SETTINGS.hero_headline_accent,
    hero_subheadline:
      input.hero_subheadline.trim().slice(0, 500) || DEFAULT_PLATFORM_SETTINGS.hero_subheadline,
    global_blocked_keywords: parseKeywordInput(input.global_blocked_keywords_raw),
    rate_limit_ip_5m: Math.max(3, Math.min(1000, Math.round(input.rate_limit_ip_5m || 20))),
    rate_limit_device_5m: Math.max(2, Math.min(500, Math.round(input.rate_limit_device_5m || 10))),
    helplines: input.helplines.filter((h) => h.region.trim() && h.contact.trim()),
    updated_at: now,
  };

  if (isUsingSupabaseBackend()) {
    const { error } = await supabaseAdmin.from("platform_settings").upsert({
      ...next,
      helplines: next.helplines as unknown as Json,
    });
    if (error) throw new Error(error.message);
    invalidatePlatformCmsCache();
  } else {
    const local = await readLocalCms();
    local.settings = next;
    await persistLocalCms(local);
  }

  await recordPlatformAudit({
    actorUserId: viewer.userId,
    actorLabel: viewer.profile.display_name,
    section: "settings",
    action: "settings.updated",
    summary:
      "Updated platform hero/banner copy, global safety filters, rate limits, and helplines.",
  });

  return next;
}

export async function managePlatformPrompts(
  headers: Headers,
  input:
    | { kind: "add"; text: string; category: "general" | "creator" | "campus" | "workplace" }
    | { kind: "toggle"; id: string; active: boolean }
    | { kind: "delete"; id: string },
) {
  const viewer = await requirePlatformAdmin(headers);

  if (isUsingSupabaseBackend()) {
    if (input.kind === "add") {
      await supabaseAdmin.from("platform_prompts").insert({
        text: input.text.trim().slice(0, 220),
        category: input.category,
        active: true,
        sort_order: Date.now() % 100000,
      });
    } else if (input.kind === "toggle") {
      await supabaseAdmin
        .from("platform_prompts")
        .update({ active: input.active })
        .eq("id", input.id);
    } else {
      await supabaseAdmin.from("platform_prompts").delete().eq("id", input.id);
    }
    invalidatePlatformCmsCache();
  } else {
    const local = await readLocalCms();
    if (input.kind === "add") {
      local.prompts.push({
        id: crypto.randomUUID(),
        text: input.text.trim().slice(0, 220),
        category: input.category,
        active: true,
        sort_order: local.prompts.length + 1,
        created_at: new Date().toISOString(),
      });
    } else if (input.kind === "toggle") {
      const found = local.prompts.find((p) => p.id === input.id);
      if (found) found.active = input.active;
    } else {
      local.prompts = local.prompts.filter((p) => p.id !== input.id);
    }
    await persistLocalCms(local);
  }

  await recordPlatformAudit({
    actorUserId: viewer.userId,
    actorLabel: viewer.profile.display_name,
    section: "prompts",
    action: `prompt.${input.kind}`,
    summary: `Modified global prompt dice pool (${input.kind}).`,
  });

  return { ok: true };
}

export async function savePlatformLegalDoc(
  headers: Headers,
  input: {
    slug: "anonymity" | "privacy" | "terms";
    title: string;
    subtitle: string;
    version: string;
    effective_date: string;
    sections: LegalDocSection[];
  },
) {
  const viewer = await requirePlatformAdmin(headers);
  const now = new Date().toISOString();
  const doc: LegalDocRecord = {
    slug: input.slug,
    title: input.title.trim() || DEFAULT_LEGAL_DOCS[input.slug].title,
    subtitle: input.subtitle.trim(),
    version: input.version.trim() || "1.0",
    effective_date: input.effective_date.trim() || "November 2026",
    sections: input.sections.filter((s) => s.heading.trim() && s.body.trim()),
    updated_at: now,
  };

  if (isUsingSupabaseBackend()) {
    const { error } = await supabaseAdmin.from("platform_legal_docs").upsert({
      slug: doc.slug,
      title: doc.title,
      subtitle: doc.subtitle,
      version: doc.version,
      effective_date: doc.effective_date,
      sections: doc.sections as unknown as Json,
      updated_at: now,
    });
    if (error) throw new Error(error.message);
  } else {
    const local = await readLocalCms();
    local.legalDocs[doc.slug] = doc;
    await persistLocalCms(local);
  }

  await recordPlatformAudit({
    actorUserId: viewer.userId,
    actorLabel: viewer.profile.display_name,
    section: "legal",
    action: `legal.${doc.slug}.saved`,
    summary: `Published ${doc.title} v${doc.version} (${doc.effective_date}).`,
  });

  return doc;
}

export async function adminUpdateAccountAccess(
  headers: Headers,
  input: {
    targetUserId: string;
    plan?: string | undefined;
    grantRole?: "admin" | "moderator" | null | undefined;
    revokeRole?: "admin" | "moderator" | null | undefined;
    note?: string | undefined;
  },
) {
  const viewer = await requirePlatformAdmin(headers);

  if (isUsingSupabaseBackend()) {
    if (input.plan) {
      await supabaseAdmin
        .from("profiles")
        .update({ plan: input.plan })
        .eq("id", input.targetUserId);
      await supabaseAdmin.from("subscriptions").insert({
        owner_user_id: input.targetUserId,
        plan: input.plan,
        provider: "manual",
        provider_ref: input.note?.trim() || "Admin Pilot Grant",
        status: "active",
      });
    }
    if (input.grantRole) {
      await supabaseAdmin
        .from("user_roles")
        .upsert(
          { user_id: input.targetUserId, role: input.grantRole },
          { onConflict: "user_id,role" },
        );
    }
    if (input.revokeRole) {
      if (input.targetUserId === viewer.userId && input.revokeRole === "admin") {
        throw new Error("You cannot revoke your own Platform Admin role.");
      }
      await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", input.targetUserId)
        .eq("role", input.revokeRole);
    }
  } else {
    if (input.targetUserId === viewer.userId && input.revokeRole === "admin") {
      throw new Error("You cannot revoke your own Platform Admin role.");
    }
    await adminApplyLocalAccountChange(input);
  }

  await recordPlatformAudit({
    actorUserId: viewer.userId,
    actorLabel: viewer.profile.display_name,
    section: "subscribers",
    action: "account.updated",
    summary: `Updated account ${input.targetUserId.slice(0, 8)}${input.plan ? ` → plan "${input.plan}"` : ""}${input.grantRole ? ` +role:${input.grantRole}` : ""}${input.revokeRole ? ` -role:${input.revokeRole}` : ""}${input.note ? ` (${input.note})` : ""}.`,
    metadata: {
      targetUserId: input.targetUserId,
      plan: input.plan ?? null,
      note: input.note ?? null,
    },
  });

  return { ok: true };
}
