import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_LEGAL_DOCS,
  DEFAULT_PLATFORM_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
} from "@/lib/tellio-cms-defaults";
import {
  adminUpdateAccountAccess,
  deleteCustomPlatformPlan,
  getAdminControlPlaneData,
  getPlanEntitlements,
  getPublicPlatformCatalog,
  savePlatformLegalDoc,
  savePlatformSettings,
  upsertPlatformPlan,
} from "@/lib/tellio-cms.server";
import {
  completeOwnerOnboarding,
  getPublicSenderPageData,
  getViewerState,
  registerOrSignInAccount,
  saveOwnerLink,
  submitRespondentMessage,
} from "@/lib/tellio-store.server";

describe("Tellio Platform Admin CMS, Dynamic Packages & Subscriber Directory", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects non-admin accounts from reading or mutating the Platform Control Plane", async () => {
    const uniqueEmail = `regular-${Date.now()}@example.com`;
    const regular = await registerOrSignInAccount({
      mode: "signup",
      email: uniqueEmail,
      password: "password123",
      displayName: "Regular User",
    });
    const regularHeaders = new Headers({ "x-tellio-session": regular.sessionToken });

    await expect(getAdminControlPlaneData(regularHeaders)).rejects.toThrow(
      /Platform Administrator privileges/i,
    );
    await expect(upsertPlatformPlan(regularHeaders, DEFAULT_PLATFORM_PLANS[1]!)).rejects.toThrow(
      /Platform Administrator privileges/i,
    );
    await expect(
      adminUpdateAccountAccess(regularHeaders, {
        targetUserId: regular.userId,
        plan: "business",
      }),
    ).rejects.toThrow(/Platform Administrator privileges/i);
  });

  it("bootstraps PLATFORM_ADMIN_EMAILS via standard login and enforces live package & entitlement edits", async () => {
    const clubEmail = `club-${Date.now()}@campus.edu.gh`;
    const bootstrapAdminEmail = `ops-${Date.now()}@mitellio.com`;
    process.env["PLATFORM_ADMIN_EMAILS"] = bootstrapAdminEmail;

    const adminAuth = await registerOrSignInAccount({
      mode: "signup",
      email: bootstrapAdminEmail,
      password: "password123",
      displayName: "Erasong Ops Admin",
    });
    const adminHeaders = new Headers({ "x-tellio-session": adminAuth.sessionToken });

    const adminViewer = await getViewerState(adminHeaders);
    expect(adminViewer?.roles).toContain("admin");

    // Create a custom Campus Club package with maxPersonalLinks = 2 and GHS 25/mo
    const savedTier = await upsertPlatformPlan(adminHeaders, {
      id: "campus-club",
      name: "Campus Club Pilot",
      tagline: "Discounted Pro access for student societies",
      badge_text: "Student Societies",
      cta_label: "Join Campus Tier",
      is_highlighted: false,
      is_public: true,
      sort_order: 4,
      price_ghs_monthly: 2500,
      price_ghs_yearly: 24000,
      price_usd_monthly: 300,
      price_usd_yearly: 2800,
      paystack_plan_monthly: null,
      paystack_plan_yearly: null,
      stripe_price_monthly: null,
      stripe_price_yearly: null,
      marketing_features: [{ label: "Up to 2 society links", included: true }],
      entitlements: {
        maxPersonalLinks: 2,
        monthlyMessageCap: null,
        allowsApprovalAndNamedModes: true,
        allowsCuratedFeed: true,
        watermarkedShareCards: false,
        allowsCustomBranding: true,
        allowsQrExport: true,
        allowsOrganizations: false,
        maxOrgMembers: 1,
        allowsStructuredForms: false,
        allowsCsvExport: false,
        allowsEscalationRules: false,
      },
    });
    expect(savedTier.id).toBe("campus-club");

    const catalog = await getPublicPlatformCatalog();
    expect(catalog.plans.some((p) => p.id === "campus-club")).toBe(true);

    // Register a student club owner on standard Free plan (1 link from onboarding)
    const clubAuth = await registerOrSignInAccount({
      mode: "signup",
      email: clubEmail,
      password: "password123",
      displayName: "Ashesi Robotics Club",
    });
    const clubHeaders = new Headers({ "x-tellio-session": clubAuth.sessionToken });
    const clubHandle = `robotics-${Date.now().toString(36).slice(-5)}`;

    await completeOwnerOnboarding(clubHeaders, {
      handle: clubHandle,
      displayName: "Ashesi Robotics Club",
      bio: "Ask our club execs anything",
      ageConfirmed: true,
      linkSlug: "general-qa",
      linkTitle: "General Q&A",
      linkPrompt: "What should we build next?",
      linkType: "private_threads",
      allowedIdentities: ["anonymous", "pseudonym", "named"],
    });

    // Free plan blocks creating a 2nd link
    await expect(
      saveOwnerLink(clubHeaders, {
        slug: "demo-day",
        title: "Demo Day Feedback",
        prompt: "Rate the showcase",
        type: "private_threads",
        allowedIdentities: ["anonymous"],
        access: "open",
        feedVisibility: "owner_only",
        keywordFiltersRaw: "",
        autoPauseLimit: 60,
        defaultContinuity: "continue",
      }),
    ).rejects.toThrow(/supports up to 1 personal link/i);

    // Admin inspects Subscriber Directory & assigns "campus-club" pilot grant
    const controlPlaneBefore = await getAdminControlPlaneData(adminHeaders);
    expect(controlPlaneBefore.accounts.some((a) => a.userId === clubAuth.userId)).toBe(true);
    expect(controlPlaneBefore.organizations.length).toBeGreaterThanOrEqual(1);

    await adminUpdateAccountAccess(adminHeaders, {
      targetUserId: clubAuth.userId,
      plan: "campus-club",
      note: "Fall Semester Campus Pilot",
    });

    const liveCaps = await getPlanEntitlements("campus-club");
    expect(liveCaps.maxPersonalLinks).toBe(2);

    // Club can now create its 2nd link under the custom CMS tier, and a 3rd is blocked
    const secondLink = await saveOwnerLink(clubHeaders, {
      slug: "demo-day",
      title: "Demo Day Feedback",
      prompt: "Rate the showcase",
      type: "group_feed",
      allowedIdentities: ["anonymous", "pseudonym"],
      access: "approval_first",
      feedVisibility: "curated",
      keywordFiltersRaw: "",
      autoPauseLimit: 60,
      defaultContinuity: "continue",
    });
    expect(secondLink.slug).toBe("demo-day");
    expect(secondLink.feed_visibility).toBe("curated");

    await expect(
      saveOwnerLink(clubHeaders, {
        slug: "third-link",
        title: "Third Link",
        prompt: "Extra",
        type: "private_threads",
        allowedIdentities: ["anonymous"],
        access: "open",
        feedVisibility: "owner_only",
        keywordFiltersRaw: "",
        autoPauseLimit: 60,
        defaultContinuity: "continue",
      }),
    ).rejects.toThrow(/supports up to 2 personal link/i);

    // Verify audit log recorded both package creation and subscriber grant, then clean up custom tier
    const controlPlaneAfter = await getAdminControlPlaneData(adminHeaders);
    expect(controlPlaneAfter.auditLogs.some((l) => l.action === "account.updated")).toBe(true);
    expect(controlPlaneAfter.auditLogs.some((l) => l.action === "plan.saved")).toBe(true);

    await deleteCustomPlatformPlan(adminHeaders, "campus-club");
  });

  it("enforces global blocked keywords and publishes versioned legal documents", async () => {
    const demoAdmin = await registerOrSignInAccount({
      mode: "demo",
      email: "founder@mitellio.com",
    });
    const adminHeaders = new Headers({ "x-tellio-session": demoAdmin.sessionToken });

    await savePlatformSettings(adminHeaders, {
      announcement_enabled: true,
      announcement_text: "Campus Pilot Open",
      announcement_link_label: "Apply",
      announcement_link_url: "/auth",
      hero_badge: DEFAULT_PLATFORM_SETTINGS.hero_badge,
      hero_headline_prefix: DEFAULT_PLATFORM_SETTINGS.hero_headline_prefix,
      hero_headline_accent: DEFAULT_PLATFORM_SETTINGS.hero_headline_accent,
      hero_subheadline: DEFAULT_PLATFORM_SETTINGS.hero_subheadline,
      global_blocked_keywords_raw: "contrabandphrase99",
      rate_limit_ip_5m: 20,
      rate_limit_device_5m: 10,
      helplines: DEFAULT_PLATFORM_SETTINGS.helplines,
    });

    const pageData = await getPublicSenderPageData({
      handle: "ama",
      slug: "honest-notes",
      cookieHeader: null,
    });
    expect(pageData).not.toBeNull();

    const match = /(\d+)\s*\+\s*(\d+)/.exec(pageData!.challenge.prompt);
    const answer = match ? String(Number(match[1]) + Number(match[2])) : "0";

    const submitted = await submitRespondentMessage({
      headers: new Headers({ "x-forwarded-for": "198.51.100.42" }),
      handle: "ama",
      slug: "honest-notes",
      identityMode: "anonymous",
      body: "Testing global keyword filter contrabandphrase99 on public link",
      continuityMode: "new",
      challengeToken: pageData!.challenge.token,
      challengeAnswer: answer,
      idempotencyKey: `cms-idem-${Date.now()}`,
    });
    expect(submitted.moderationState).toBe("pending_review");

    const updatedDoc = await savePlatformLegalDoc(adminHeaders, {
      slug: "privacy",
      title: "Privacy Policy",
      subtitle: "Updated data minimization policy",
      version: "1.2",
      effective_date: "December 2026",
      sections: [{ heading: "1. Core Principle", body: "Zero respondent unmasking." }],
    });
    expect(updatedDoc.version).toBe("1.2");

    await savePlatformLegalDoc(adminHeaders, DEFAULT_LEGAL_DOCS.privacy);

    // Restore default settings so local dev state stays clean
    await savePlatformSettings(adminHeaders, {
      announcement_enabled: DEFAULT_PLATFORM_SETTINGS.announcement_enabled,
      announcement_text: DEFAULT_PLATFORM_SETTINGS.announcement_text,
      announcement_link_label: DEFAULT_PLATFORM_SETTINGS.announcement_link_label,
      announcement_link_url: DEFAULT_PLATFORM_SETTINGS.announcement_link_url,
      hero_badge: DEFAULT_PLATFORM_SETTINGS.hero_badge,
      hero_headline_prefix: DEFAULT_PLATFORM_SETTINGS.hero_headline_prefix,
      hero_headline_accent: DEFAULT_PLATFORM_SETTINGS.hero_headline_accent,
      hero_subheadline: DEFAULT_PLATFORM_SETTINGS.hero_subheadline,
      global_blocked_keywords_raw: "",
      rate_limit_ip_5m: DEFAULT_PLATFORM_SETTINGS.rate_limit_ip_5m,
      rate_limit_device_5m: DEFAULT_PLATFORM_SETTINGS.rate_limit_device_5m,
      helplines: DEFAULT_PLATFORM_SETTINGS.helplines,
    });
  });
});
