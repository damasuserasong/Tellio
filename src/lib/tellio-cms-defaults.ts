export type BillingInterval = "monthly" | "yearly";
export type SupportedCurrency = "GHS" | "USD";

export interface PlanEntitlements {
  maxPersonalLinks: number;
  monthlyMessageCap: number | null;
  allowsApprovalAndNamedModes: boolean;
  allowsCuratedFeed: boolean;
  watermarkedShareCards: boolean;
  allowsCustomBranding: boolean;
  allowsQrExport: boolean;
  allowsOrganizations: boolean;
  maxOrgMembers: number;
  allowsStructuredForms: boolean;
  allowsCsvExport: boolean;
  allowsEscalationRules: boolean;
}

export interface PlanMarketingFeature {
  label: string;
  included: boolean;
}

export interface PlanPackageRecord {
  id: string;
  name: string;
  tagline: string;
  badge_text: string | null;
  cta_label: string;
  is_highlighted: boolean;
  is_public: boolean;
  sort_order: number;
  price_ghs_monthly: number;
  price_ghs_yearly: number;
  price_usd_monthly: number;
  price_usd_yearly: number;
  paystack_plan_monthly: string | null;
  paystack_plan_yearly: string | null;
  stripe_price_monthly: string | null;
  stripe_price_yearly: string | null;
  marketing_features: PlanMarketingFeature[];
  entitlements: PlanEntitlements;
  updated_at: string;
}

export interface CrisisHelpline {
  region: string;
  label: string;
  contact: string;
  url?: string;
}

export interface PlatformSettingsRecord {
  key: "singleton";
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_link_label: string;
  announcement_link_url: string;
  hero_badge: string;
  hero_headline_prefix: string;
  hero_headline_accent: string;
  hero_subheadline: string;
  global_blocked_keywords: string[];
  rate_limit_ip_5m: number;
  rate_limit_device_5m: number;
  helplines: CrisisHelpline[];
  updated_at: string;
}

export interface PromptItemRecord {
  id: string;
  text: string;
  category: "general" | "creator" | "campus" | "workplace";
  active: boolean;
  sort_order: number;
  created_at: string;
}

export interface LegalDocSection {
  heading: string;
  body: string;
}

export interface LegalDocRecord {
  slug: "anonymity" | "privacy" | "terms";
  title: string;
  subtitle: string;
  version: string;
  effective_date: string;
  sections: LegalDocSection[];
  updated_at: string;
}

export interface PlatformAuditEntry {
  id: string;
  actor_user_id: string | null;
  actor_label: string;
  section: string;
  action: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminAccountSummary {
  userId: string;
  email: string;
  handle: string | null;
  displayName: string;
  plan: string;
  roles: Array<"admin" | "moderator" | "user">;
  personalLinkCount: number;
  organizationCount: number;
  subscriptionProvider: string | null;
  subscriptionStatus: string | null;
  createdAt: string;
}

export interface AdminOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  plan: string;
  brandColor: string;
  ownerName: string;
  ownerEmail: string;
  memberCount: number;
  linkCount: number;
  threadCount: number;
  createdAt: string;
}

export function formatMinorCurrency(amountMinor: number, currency: SupportedCurrency): string {
  if (amountMinor <= 0) return "Free";
  const major = amountMinor / 100;
  const formatted = Number.isInteger(major) ? String(major) : major.toFixed(2);
  return currency === "GHS" ? `GH₵${formatted}` : `$${formatted}`;
}

export function computeYearlySavingsPercent(monthlyMinor: number, yearlyMinor: number): number {
  if (monthlyMinor <= 0 || yearlyMinor <= 0) return 0;
  const fullYear = monthlyMinor * 12;
  if (yearlyMinor >= fullYear) return 0;
  return Math.round(((fullYear - yearlyMinor) / fullYear) * 100);
}

export const DEFAULT_PLATFORM_PLANS: PlanPackageRecord[] = [
  {
    id: "free",
    name: "Personal",
    tagline: "For individuals, students & casual Q&As",
    badge_text: null,
    cta_label: "Get started free",
    is_highlighted: false,
    is_public: true,
    sort_order: 1,
    price_ghs_monthly: 0,
    price_ghs_yearly: 0,
    price_usd_monthly: 0,
    price_usd_yearly: 0,
    paystack_plan_monthly: null,
    paystack_plan_yearly: null,
    stripe_price_monthly: null,
    stripe_price_yearly: null,
    marketing_features: [
      { label: "1 public shareable link", included: true },
      { label: "1-on-1 private threads & owner-only feed", included: true },
      { label: "Anonymous, chosen name & real name modes", included: true },
      { label: "Two-way replies & TL-XXXX-XXXX recovery codes", included: true },
      { label: "Watermarked reply share cards", included: true },
      { label: "Approval-first & curated public feeds", included: false },
    ],
    entitlements: {
      maxPersonalLinks: 1,
      monthlyMessageCap: 500,
      allowsApprovalAndNamedModes: false,
      allowsCuratedFeed: false,
      watermarkedShareCards: true,
      allowsCustomBranding: false,
      allowsQrExport: false,
      allowsOrganizations: false,
      maxOrgMembers: 1,
      allowsStructuredForms: false,
      allowsCsvExport: false,
      allowsEscalationRules: false,
    },
    updated_at: "2026-11-24T00:00:00.000Z",
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "For creators, campus clubs & community hosts",
    badge_text: "Creators & Clubs",
    cta_label: "Upgrade to Pro",
    is_highlighted: true,
    is_public: true,
    sort_order: 2,
    price_ghs_monthly: 4900,
    price_ghs_yearly: 47000,
    price_usd_monthly: 500,
    price_usd_yearly: 4800,
    paystack_plan_monthly: null,
    paystack_plan_yearly: null,
    stripe_price_monthly: null,
    stripe_price_yearly: null,
    marketing_features: [
      { label: "Up to 15 links per profile", included: true },
      { label: "Approval-first & Named-only link modes", included: true },
      { label: "Curated public Q&A feed publishing", included: true },
      { label: "Custom brand colors & unwatermarked cards", included: true },
      { label: "Downloadable SVG & PNG QR codes", included: true },
      { label: "Multi-member team inbox & forms", included: false },
    ],
    entitlements: {
      maxPersonalLinks: 15,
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
    updated_at: "2026-11-24T00:00:00.000Z",
  },
  {
    id: "business",
    name: "Business Suite",
    tagline: "For companies, schools, churches, NGOs & events",
    badge_text: "Teams & Organizations",
    cta_label: "Launch Business Workspace",
    is_highlighted: false,
    is_public: true,
    sort_order: 3,
    price_ghs_monthly: 19900,
    price_ghs_yearly: 190000,
    price_usd_monthly: 1900,
    price_usd_yearly: 18000,
    paystack_plan_monthly: null,
    paystack_plan_yearly: null,
    stripe_price_monthly: null,
    stripe_price_yearly: null,
    marketing_features: [
      { label: "Unlimited department, branch & event QR links", included: true },
      { label: "Role-based team inbox (Admin, Responder, Viewer)", included: true },
      { label: "Structured forms (1–5 ratings, choices, text)", included: true },
      { label: "Urgent keyword escalation alerts", included: true },
      { label: "Analytics, audited CSV export & compliance log", included: true },
      { label: "Zero sender IP or device unmasking guarantee", included: true },
    ],
    entitlements: {
      maxPersonalLinks: 100,
      monthlyMessageCap: null,
      allowsApprovalAndNamedModes: true,
      allowsCuratedFeed: true,
      watermarkedShareCards: false,
      allowsCustomBranding: true,
      allowsQrExport: true,
      allowsOrganizations: true,
      maxOrgMembers: 50,
      allowsStructuredForms: true,
      allowsCsvExport: true,
      allowsEscalationRules: true,
    },
    updated_at: "2026-11-24T00:00:00.000Z",
  },
];

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsRecord = {
  key: "singleton",
  announcement_enabled: false,
  announcement_text:
    "Tellio Pilot is live — Campus clubs & organizations can apply for Pro/Business access.",
  announcement_link_label: "Claim your link",
  announcement_link_url: "/auth",
  hero_badge: "Zero fake messages • Zero paid reveals • PWA ready",
  hero_headline_prefix: "Your voice,",
  hero_headline_accent: "your terms.",
  hero_subheadline:
    "Tellio gives individuals, creators, and organizations a trusted link for honest two-way conversations. Senders never need an account and choose how they appear: anonymous, under a chosen name, or under their real name.",
  global_blocked_keywords: [],
  rate_limit_ip_5m: 20,
  rate_limit_device_5m: 10,
  helplines: [
    {
      region: "Ghana",
      label: "Mental Health Helpline & Emergency",
      contact: "+233 20 685 3800 / National Emergency: 112",
    },
    {
      region: "US & Canada",
      label: "Suicide & Crisis Lifeline",
      contact: "Call or text 988",
    },
    {
      region: "United Kingdom",
      label: "Samaritans",
      contact: "Call 116 123",
    },
    {
      region: "Global",
      label: "International Helpline Directory",
      contact: "findahelpline.com",
      url: "https://findahelpline.com",
    },
  ],
  updated_at: "2026-11-24T00:00:00.000Z",
};

export const DEFAULT_PLATFORM_PROMPTS: PromptItemRecord[] = [
  {
    id: "p-1",
    text: "What is one thing I could do better this month?",
    category: "general",
    active: true,
    sort_order: 1,
    created_at: "2026-11-24T00:00:00.000Z",
  },
  {
    id: "p-2",
    text: "Ask me something you have been curious about.",
    category: "creator",
    active: true,
    sort_order: 2,
    created_at: "2026-11-24T00:00:00.000Z",
  },
  {
    id: "p-3",
    text: "Share honest feedback you wish more people gave.",
    category: "general",
    active: true,
    sort_order: 3,
    created_at: "2026-11-24T00:00:00.000Z",
  },
  {
    id: "p-4",
    text: "What is working well right now in our group, and what feels off?",
    category: "campus",
    active: true,
    sort_order: 4,
    created_at: "2026-11-24T00:00:00.000Z",
  },
  {
    id: "p-5",
    text: "If you could suggest one improvement to our team workflow or space, what would it be?",
    category: "workplace",
    active: true,
    sort_order: 5,
    created_at: "2026-11-24T00:00:00.000Z",
  },
];

export const DEFAULT_LEGAL_DOCS: Record<"anonymity" | "privacy" | "terms", LegalDocRecord> = {
  anonymity: {
    slug: "anonymity",
    title: "Anonymity & Logging Statement",
    subtitle:
      "When you send an anonymous message on Tellio, neither the link owner, nor a Business workspace administrator, nor Tellio staff can unmask who you are through the product.",
    version: "1.0",
    effective_date: "November 2026",
    sections: [
      {
        heading: "Continuity Without Accounts",
        body: "When you start a private thread, Tellio generates a random secret link and an 8-character recovery code (TL-XXXX-XXXX) and shows them to you once. Only their SHA-256 hashes are saved in PostgreSQL, and column-level database permissions revoke read access on hash columns from authenticated owners.",
      },
      {
        heading: "Workplace & Club Anonymity Guarantee",
        body: "Even Pro club hosts, Business workspace administrators, and Platform Admins have zero dashboard view, API query, or CSV export that returns a respondent's device token, IP address, or browser fingerprint.",
      },
    ],
    updated_at: "2026-11-24T00:00:00.000Z",
  },
  privacy: {
    slug: "privacy",
    title: "Privacy Policy",
    subtitle:
      "Plain-language explanation of what data Tellio (mitellio.com) collects from account holders (owners, clubs, and organization members) and from respondents.",
    version: "1.0",
    effective_date: "November 2026",
    sections: [
      {
        heading: "1. Account Holders (Owners, Clubs & Teams)",
        body: "Accounts exist solely for link owners and Business workspace members. When you sign up, we store your email address, authentication credentials, public handle, display name, optional bio and avatar, notification preferences, subscription status, and workspace role memberships.",
      },
      {
        heading: "2. Respondents (Message Senders)",
        body: "Respondents never create accounts. We store the text of your message, any structured form responses you submit, your chosen display mode (anonymous alias, chosen name, or self-declared real name), and a one-way SHA-256 hash of an HttpOnly continuity cookie salted with the specific link ID.",
      },
      {
        heading: "3. Abuse Prevention & Short-Lived Rate Limits",
        body: "To stop bot floods and harassment, public endpoints compute a daily-salted one-way hash bucket key for sliding-window rate limiting (pruned within 48 hours). Raw IP addresses and user-agent strings are never attached to message rows or shown to owners, organization admins, or CSV exports.",
      },
      {
        heading: "4. Retention, Deletion & Tombstoning",
        body: "Respondents with access to their private thread link or recovery code may delete their own messages at any time, immediately tombstoning the content. Business workspaces configure workspace retention windows (default 365 days).",
      },
      {
        heading: "5. Payments & Regulatory Compliance",
        body: "Subscription payments for Pro and Business plans are processed directly by Paystack (cards and mobile money) or Stripe; Tellio stores no payment card numbers or mobile money PINs. Tellio operates in accordance with Ghana's Data Protection Act, 2012 (Act 843) and international data-minimization standards (GDPR).",
      },
    ],
    updated_at: "2026-11-24T00:00:00.000Z",
  },
  terms: {
    slug: "terms",
    title: "Terms of Service & Community Guidelines",
    subtitle: "Acceptable use rules, age policy, and moderation standards across Tellio.",
    version: "1.0",
    effective_date: "November 2026",
    sections: [
      {
        heading: "1. Purpose of Tellio",
        body: "Tellio gives individuals, creators, clubs, and organizations a respectful space to receive questions, candid feedback, and two-way dialogue. Choosing anonymity is a tool for honesty — never a shield for abuse.",
      },
      {
        heading: "2. Minimum Age Requirement",
        body: "Tellio is not designed for children. Account owners must confirm during onboarding that they are at least 16 years old (or the applicable age of digital consent in their jurisdiction).",
      },
      {
        heading: "3. Prohibited Content & Conduct",
        body: "Bullying, targeted harassment, threats of violence, encouragement of self-harm, doxxing, child exploitation material, automated bot flooding, phishing links, and impersonation under Real Name mode are strictly prohibited.",
      },
      {
        heading: "4. Layered Moderation & Enforcement",
        body: "Every link includes rate limits, spam verification, keyword filters, sender blocking, and abuse reporting. Reported messages preserve a text snapshot for platform moderators, who may block abusive device hashes or pause links that violate these guidelines.",
      },
      {
        heading: "5. Official Reporting Disclaimer",
        body: "Tellio Business workspaces help organizations listen and respond, and do not replace statutory workplace grievance procedures, campus safeguarding offices, or emergency law-enforcement reporting.",
      },
    ],
    updated_at: "2026-11-24T00:00:00.000Z",
  },
};

export function findEntitlementsForPlan(
  plans: PlanPackageRecord[],
  planId: string | null | undefined,
): PlanEntitlements {
  const matched =
    plans.find((p) => p.id === (planId || "free")) ??
    plans.find((p) => p.id === "free") ??
    DEFAULT_PLATFORM_PLANS[0]!;
  return matched.entitlements;
}
