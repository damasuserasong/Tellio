import fs from "node:fs/promises";
import path from "node:path";

import { hasSupabaseServiceRole, supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  createHumanChallenge,
  extractAnonymousNetworkHint,
  generateRecoveryCode,
  hashRateLimitBucket,
  parseCookieValue,
  randomHex,
  sha256Hex,
  verifyHumanChallenge,
  type HumanChallenge,
} from "./tellio-crypto.server";
import { dispatchOwnerNotification, sendWebPush } from "./tellio-notifications.server";
import type { AdminAccountSummary, AdminOrganizationSummary } from "./tellio-cms-defaults";
import { getPlanEntitlements, getPublicPlatformCatalog } from "./tellio-cms.server";
import {
  pgCreateBusinessOrganization,
  pgDeleteRespondentOwnMessage,
  pgGetOrganizationSuiteData,
  pgGetOwnerDashboardData,
  pgGetPlatformAdminQueue,
  pgGetPublicProfilePageData,
  pgGetPublicSenderPageData,
  pgGetRespondentPrivateThread,
  pgManageOrganizationConfig,
  pgMarkThreadRead,
  pgPostOwnerOrMemberReply,
  pgRemovePushSubscription,
  pgReplyAsRespondentInThread,
  pgResolvePlatformReport,
  pgSaveOwnerLink,
  pgSavePushSubscription,
  pgSetLinkStatus,
  pgSubmitAbuseReport,
  pgSubmitRespondentMessage,
  pgUpdateMessageControls,
  pgUpdateOwnerSettings,
  pgUpdateThreadControls,
} from "./tellio-supabase-store.server";
import {
  TIER_CAPABILITIES,
  containsSelfHarmSignal,
  evaluateMessageModeration,
  formatIdentityLabel,
  generateAliasFromHex,
  isValidHandle,
  isValidSlug,
  matchEscalationRules,
  normalizeHandle,
  normalizeRecoveryCode,
  normalizeSlug,
  parseKeywordInput,
  suggestCategoryByKeywords,
  validateIdentityChoice,
  validateStructuredFormAnswers,
  type AccessMode,
  type FeedVisibility,
  type IdentityMode,
  type LinkType,
  type OrgRole,
  type PlanTier,
  type StructuredFormAnswers,
  type StructuredFormField,
  type WorkflowStatus,
} from "./tellio-rules";

export interface UserAccountRecord {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface ProfileRecord {
  id: string;
  handle: string | null;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  age_confirmed: boolean;
  plan: string;
  theme_color: string;
  created_at: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  brand_color: string;
  welcome_message: string;
  plan: "business";
  retention_days: number;
  created_by: string;
  created_at: string;
}

export interface MembershipRecord {
  id: string;
  organization_id: string;
  user_id: string;
  member_email?: string;
  member_name?: string;
  role: OrgRole;
  created_at: string;
}

export interface CategoryRecord {
  id: string;
  organization_id: string;
  name: string;
  color: string;
  keywords: string[];
  created_at: string;
}

export interface FormTemplateRecord {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  fields: StructuredFormField[];
  created_at: string;
}

export interface EscalationRuleRecord {
  id: string;
  organization_id: string;
  name: string;
  keywords: string[];
  notify_emails: string[];
  active: boolean;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  actor_label: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface LinkRecord {
  id: string;
  owner_id: string;
  organization_id: string | null;
  form_id: string | null;
  slug: string;
  title: string;
  prompt: string;
  type: LinkType;
  allowed_identities: IdentityMode[];
  access: AccessMode;
  feed_visibility: FeedVisibility;
  status: "active" | "paused";
  keyword_filters: string[];
  auto_pause_limit: number;
  default_continuity: "continue" | "new";
  responder_voice: string;
  created_at: string;
}

export interface RespondentIdentityRecord {
  id: string;
  link_id: string;
  device_token_hash: string;
  alias: string;
  display_name: string | null;
  identity_mode: IdentityMode;
  blocked: boolean;
  created_at: string;
}

export interface ThreadRecord {
  id: string;
  link_id: string;
  type: "private" | "feed";
  respondent_identity_id: string | null;
  public_label: string;
  owner_label: string | null;
  state: "pending" | "open" | "closed" | "blocked";
  workflow_status: WorkflowStatus;
  assigned_to: string | null;
  category_id: string | null;
  tags: string[];
  secret_hash: string | null;
  recovery_code_hash: string | null;
  owner_unread: number;
  pinned: boolean;
  last_message_at: string;
  created_at: string;
}

export interface MessageRecord {
  id: string;
  thread_id: string;
  sender_type: "respondent" | "owner" | "member";
  responder_label: string | null;
  identity_id: string | null;
  body: string;
  form_response: StructuredFormAnswers | null;
  reply_to_id: string | null;
  state: "visible" | "pending_review" | "hidden" | "published";
  pinned: boolean;
  answered: boolean;
  moderation_score: number;
  deleted_at: string | null;
  idempotency_key: string | null;
  created_at: string;
}

export interface ReportRecord {
  id: string;
  message_id: string;
  reporter_id: string;
  reason: string;
  message_snapshot: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
}

export interface NotificationPrefRecord {
  user_id: string;
  push_enabled: boolean;
  email_enabled: boolean;
  digest_frequency: "instant" | "daily" | "weekly" | "off";
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  show_message_preview: boolean;
  updated_at: string;
}

interface LocalDatabaseState {
  users: UserAccountRecord[];
  roles: Array<{ user_id: string; role: "admin" | "moderator" | "user" }>;
  profiles: ProfileRecord[];
  organizations: OrganizationRecord[];
  memberships: MembershipRecord[];
  categories: CategoryRecord[];
  form_templates: FormTemplateRecord[];
  escalation_rules: EscalationRuleRecord[];
  audit_logs: AuditLogRecord[];
  links: LinkRecord[];
  respondent_identities: RespondentIdentityRecord[];
  threads: ThreadRecord[];
  messages: MessageRecord[];
  reports: ReportRecord[];
  notification_prefs: NotificationPrefRecord[];
  rate_limit_events: Array<{ bucket_key: string; created_at: string }>;
  otp_codes: Array<{ email: string; codeHash: string; exp: number }>;
  push_subscriptions?: PushSubscriptionRecord[];
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  created_at: string;
}

const LOCAL_DB_PATH = path.resolve(process.cwd(), ".data", "tellio-store.json");

function getSessionSecret(): string {
  return (
    process.env["TELLIO_CHALLENGE_SECRET"] ??
    process.env["SUPABASE_SERVICE_ROLE_KEY"] ??
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    "tellio-local-session-hmac-key"
  );
}

export async function signLocalSessionToken(userId: string, email: string): Promise<string> {
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ sub: userId, email, exp }), "utf8").toString(
    "base64url",
  );
  const sig = await sha256Hex(`${payload}.${getSessionSecret()}`);
  return `${payload}.${sig}`;
}

export async function verifyLocalSessionToken(
  token: string | null | undefined,
): Promise<{ userId: string; email: string } | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expectedSig = await sha256Hex(`${parts[0]}.${getSessionSecret()}`);
  if (expectedSig !== parts[1]) return null;
  try {
    const parsed = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as {
      sub?: string;
      email?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.email || !parsed.exp || Date.now() > parsed.exp) return null;
    return { userId: parsed.sub, email: parsed.email };
  } catch {
    return null;
  }
}

let cachedLocalDb: LocalDatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function buildInitialSeedState(): Promise<LocalDatabaseState> {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 1000 * 60 * 48).toISOString();
  const yesterday = new Date(Date.now() - 1000 * 60 * 60 * 22).toISOString();

  const demoOwnerId = "11111111-1111-4111-8111-111111111111";
  const demoResponderId = "22222222-2222-4222-8222-222222222222";
  const demoOrgId = "33333333-3333-4333-8333-333333333333";

  const personalLinkId = "44444444-4444-4444-8444-444444444444";
  const feedLinkId = "55555555-5555-4555-8555-555555555555";
  const orgLinkId = "66666666-6666-4666-8666-666666666666";
  const formId = "77777777-7777-4777-8777-777777777777";
  const catServiceId = "88888888-8888-4888-8888-888888888881";
  const catCultureId = "88888888-8888-4888-8888-888888888882";
  const catSafetyId = "88888888-8888-4888-8888-888888888883";

  const ident1Id = "99999999-9999-4999-8999-999999999991";
  const ident2Id = "99999999-9999-4999-8999-999999999992";
  const ident3Id = "99999999-9999-4999-8999-999999999993";

  const privateThreadId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const feedThreadId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
  const orgThreadId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";

  const demoPassHash = await sha256Hex(`pw:tellio-demo-2026:${getSessionSecret()}`);
  const sampleSecretHash = await sha256Hex("demo-private-thread-secret");
  const sampleRecoveryHash = await sha256Hex("TLDEMO2026");

  return {
    users: [
      {
        id: demoOwnerId,
        email: "founder@mitellio.com",
        passwordHash: demoPassHash,
        createdAt: yesterday,
      },
      {
        id: demoResponderId,
        email: "ops@erasong.com",
        passwordHash: demoPassHash,
        createdAt: yesterday,
      },
    ],
    roles: [
      { user_id: demoOwnerId, role: "admin" },
      { user_id: demoResponderId, role: "user" },
    ],
    profiles: [
      {
        id: demoOwnerId,
        handle: "ama",
        display_name: "Ama Mensah",
        bio: "Product lead & community host in Accra. Ask candid questions, share project feedback, or start a private thread on your terms.",
        avatar_url: null,
        age_confirmed: true,
        plan: "business",
        theme_color: "#00C7B7",
        created_at: yesterday,
      },
      {
        id: demoResponderId,
        handle: "kofi",
        display_name: "Kofi Boateng",
        bio: "Operations coordinator at Erasong Campus Hub.",
        avatar_url: null,
        age_confirmed: true,
        plan: "pro",
        theme_color: "#00C7B7",
        created_at: yesterday,
      },
    ],
    organizations: [
      {
        id: demoOrgId,
        name: "Erasong Campus Hub",
        slug: "erasong-hub",
        logo_url: null,
        brand_color: "#00C7B7",
        welcome_message:
          "Tell us how our spaces, workshops, and support services feel to you. Anonymous submissions never record IP addresses or personal identifiers.",
        plan: "business",
        retention_days: 365,
        created_by: demoOwnerId,
        created_at: yesterday,
      },
    ],
    memberships: [
      {
        id: crypto.randomUUID(),
        organization_id: demoOrgId,
        user_id: demoOwnerId,
        member_email: "founder@mitellio.com",
        member_name: "Ama Mensah",
        role: "admin",
        created_at: yesterday,
      },
      {
        id: crypto.randomUUID(),
        organization_id: demoOrgId,
        user_id: demoResponderId,
        member_email: "ops@erasong.com",
        member_name: "Kofi Boateng",
        role: "responder",
        created_at: yesterday,
      },
    ],
    categories: [
      {
        id: catServiceId,
        organization_id: demoOrgId,
        name: "Service & Support",
        color: "#00C7B7",
        keywords: ["mentor", "support", "session", "help", "slow"],
        created_at: yesterday,
      },
      {
        id: catCultureId,
        organization_id: demoOrgId,
        name: "Facilities & Events",
        color: "#74E3D5",
        keywords: ["wifi", "room", "power", "ac", "event", "hall"],
        created_at: yesterday,
      },
      {
        id: catSafetyId,
        organization_id: demoOrgId,
        name: "Trust & Conduct",
        color: "#F59E0B",
        keywords: ["harassment", "urgent", "safety", "unfair"],
        created_at: yesterday,
      },
    ],
    form_templates: [
      {
        id: formId,
        organization_id: demoOrgId,
        name: "Experience Check-In",
        description: "Optional structured ratings alongside your message.",
        fields: [
          {
            id: "overall_rating",
            label: "How would you rate today's experience?",
            type: "rating",
            required: true,
          },
          {
            id: "area",
            label: "Which area does this relate to?",
            type: "choice",
            required: false,
            options: ["Co-working Space", "Mentorship", "Events & Workshops", "Leadership"],
          },
        ],
        created_at: yesterday,
      },
    ],
    escalation_rules: [
      {
        id: crypto.randomUUID(),
        organization_id: demoOrgId,
        name: "Safety & Harassment Escalation",
        keywords: ["harassment", "unsafe", "emergency", "threat"],
        notify_emails: ["founder@mitellio.com"],
        active: true,
        created_at: yesterday,
      },
    ],
    audit_logs: [
      {
        id: crypto.randomUUID(),
        organization_id: demoOrgId,
        actor_user_id: demoOwnerId,
        actor_label: "Ama Mensah",
        action: "workspace.created",
        target_type: "organization",
        target_id: demoOrgId,
        metadata: { slug: "erasong-hub" },
        created_at: yesterday,
      },
    ],
    links: [
      {
        id: personalLinkId,
        owner_id: demoOwnerId,
        organization_id: null,
        form_id: null,
        slug: "honest-notes",
        title: "Honest feedback & 1-on-1 questions",
        prompt:
          "What is one thing I could do better this month, or something you've wanted to ask?",
        type: "private_threads",
        allowed_identities: ["anonymous", "pseudonym", "named"],
        access: "open",
        feed_visibility: "owner_only",
        status: "active",
        keyword_filters: ["spamlink"],
        auto_pause_limit: 60,
        default_continuity: "continue",
        responder_voice: "Ama Mensah",
        created_at: yesterday,
      },
      {
        id: feedLinkId,
        owner_id: demoOwnerId,
        organization_id: null,
        form_id: null,
        slug: "townhall-qa",
        title: "Friday Product Townhall Q&A",
        prompt:
          "Drop questions for Friday's live Q&A. Selected questions and answers are published below.",
        type: "group_feed",
        allowed_identities: ["anonymous", "pseudonym", "named"],
        access: "open",
        feed_visibility: "curated",
        status: "active",
        keyword_filters: [],
        auto_pause_limit: 120,
        default_continuity: "continue",
        responder_voice: "Ama Mensah",
        created_at: yesterday,
      },
      {
        id: orgLinkId,
        owner_id: demoOwnerId,
        organization_id: demoOrgId,
        form_id: formId,
        slug: "front-desk",
        title: "Hub Member & Visitor Feedback",
        prompt:
          "Scan at the front desk to tell us what worked well today and what needs attention.",
        type: "private_threads",
        allowed_identities: ["anonymous", "pseudonym", "named"],
        access: "open",
        feed_visibility: "owner_only",
        status: "active",
        keyword_filters: [],
        auto_pause_limit: 200,
        default_continuity: "continue",
        responder_voice: "Erasong Hub Team",
        created_at: yesterday,
      },
    ],
    respondent_identities: [
      {
        id: ident1Id,
        link_id: personalLinkId,
        device_token_hash: await sha256Hex("seed-device-1"),
        alias: "Teal Falcon",
        display_name: null,
        identity_mode: "anonymous",
        blocked: false,
        created_at: yesterday,
      },
      {
        id: ident2Id,
        link_id: feedLinkId,
        device_token_hash: await sha256Hex("seed-device-2"),
        alias: "Amber Heron",
        display_name: "Nana K.",
        identity_mode: "pseudonym",
        blocked: false,
        created_at: yesterday,
      },
      {
        id: ident3Id,
        link_id: orgLinkId,
        device_token_hash: await sha256Hex("seed-device-3"),
        alias: "Calm Otter",
        display_name: null,
        identity_mode: "anonymous",
        blocked: false,
        created_at: earlier,
      },
    ],
    threads: [
      {
        id: privateThreadId,
        link_id: personalLinkId,
        type: "private",
        respondent_identity_id: ident1Id,
        public_label: "Teal Falcon",
        owner_label: "Design critique contributor",
        state: "open",
        workflow_status: "in_progress",
        assigned_to: null,
        category_id: null,
        tags: ["product"],
        secret_hash: sampleSecretHash,
        recovery_code_hash: sampleRecoveryHash,
        owner_unread: 1,
        pinned: true,
        last_message_at: earlier,
        created_at: yesterday,
      },
      {
        id: feedThreadId,
        link_id: feedLinkId,
        type: "feed",
        respondent_identity_id: null,
        public_label: "Friday Product Townhall Q&A",
        owner_label: null,
        state: "open",
        workflow_status: "new",
        assigned_to: null,
        category_id: null,
        tags: [],
        secret_hash: null,
        recovery_code_hash: null,
        owner_unread: 0,
        pinned: false,
        last_message_at: earlier,
        created_at: yesterday,
      },
      {
        id: orgThreadId,
        link_id: orgLinkId,
        type: "private",
        respondent_identity_id: ident3Id,
        public_label: "Calm Otter",
        owner_label: null,
        state: "open",
        workflow_status: "new",
        assigned_to: demoResponderId,
        category_id: catCultureId,
        tags: ["wifi", "quiet-zone"],
        secret_hash: await sha256Hex("seed-org-thread-secret"),
        recovery_code_hash: await sha256Hex("TLHUB9421"),
        owner_unread: 1,
        pinned: false,
        last_message_at: now,
        created_at: earlier,
      },
    ],
    messages: [
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
        thread_id: privateThreadId,
        sender_type: "respondent",
        responder_label: null,
        identity_id: ident1Id,
        body: "Your sprint demos are super clear, though sharing the slide deck 10 minutes beforehand would make it much easier for quieter folks to prepare questions.",
        form_response: null,
        reply_to_id: null,
        state: "visible",
        pinned: false,
        answered: true,
        moderation_score: 0.02,
        deleted_at: null,
        idempotency_key: "seed-msg-1",
        created_at: yesterday,
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
        thread_id: privateThreadId,
        sender_type: "owner",
        responder_label: "Ama Mensah",
        identity_id: null,
        body: "Thank you — that is genuinely actionable. Starting this Friday I'll post the agenda and deck in advance.",
        form_response: null,
        reply_to_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
        state: "visible",
        pinned: false,
        answered: false,
        moderation_score: 0,
        deleted_at: null,
        idempotency_key: "seed-msg-2",
        created_at: earlier,
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3",
        thread_id: feedThreadId,
        sender_type: "respondent",
        responder_label: null,
        identity_id: ident2Id,
        body: "Will Tellio ever sell hints about who sent an anonymous message like other Q&A apps do?",
        form_response: null,
        reply_to_id: null,
        state: "published",
        pinned: true,
        answered: true,
        moderation_score: 0.01,
        deleted_at: null,
        idempotency_key: "seed-msg-3",
        created_at: yesterday,
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4",
        thread_id: feedThreadId,
        sender_type: "owner",
        responder_label: "Ama Mensah",
        identity_id: null,
        body: "Never. Trust is the product — we don't store sender IPs or device fingerprints on messages, and there is no paid reveal feature.",
        form_response: null,
        reply_to_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3",
        state: "published",
        pinned: false,
        answered: false,
        moderation_score: 0,
        deleted_at: null,
        idempotency_key: "seed-msg-4",
        created_at: earlier,
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5",
        thread_id: orgThreadId,
        sender_type: "respondent",
        responder_label: null,
        identity_id: ident3Id,
        body: "The quiet study room WiFi dropped twice during the afternoon workshop, though the host handled the backup hotspot really smoothly.",
        form_response: { overall_rating: 4, area: "Co-working Space" },
        reply_to_id: null,
        state: "visible",
        pinned: false,
        answered: false,
        moderation_score: 0.03,
        deleted_at: null,
        idempotency_key: "seed-msg-5",
        created_at: now,
      },
    ],
    reports: [],
    notification_prefs: [
      {
        user_id: demoOwnerId,
        push_enabled: true,
        email_enabled: true,
        digest_frequency: "instant",
        quiet_hours_start: "22:00",
        quiet_hours_end: "07:00",
        show_message_preview: false,
        updated_at: yesterday,
      },
    ],
    rate_limit_events: [],
    otp_codes: [],
  };
}

function assertLocalStoreAllowed(): void {
  if (
    process.env["NODE_ENV"] === "production" &&
    !isUsingSupabaseBackend() &&
    process.env["TELLIO_ALLOW_LOCAL_STORE"] !== "1"
  ) {
    throw new Error(
      "Production requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or TELLIO_ALLOW_LOCAL_STORE=1 for a single-instance persistent-disk pilot).",
    );
  }
}

async function readLocalDb(): Promise<LocalDatabaseState> {
  assertLocalStoreAllowed();
  if (cachedLocalDb) return cachedLocalDb;
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, "utf8");
    cachedLocalDb = JSON.parse(raw) as LocalDatabaseState;
    return cachedLocalDb;
  } catch {
    const seeded = await buildInitialSeedState();
    cachedLocalDb = seeded;
    await persistLocalDb(seeded);
    return seeded;
  }
}

async function persistLocalDb(state: LocalDatabaseState): Promise<void> {
  cachedLocalDb = state;
  writeQueue = writeQueue.then(async () => {
    try {
      await fs.mkdir(path.dirname(LOCAL_DB_PATH), { recursive: true });
      await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(state, null, 2), "utf8");
    } catch {
      // Read-only edge runtime fallback keeps in-memory state
    }
  });
  await writeQueue;
}

export function isUsingSupabaseBackend(): boolean {
  return hasSupabaseServiceRole();
}

export async function checkAndRecordRateLimit(
  bucketKey: string,
  maxEvents: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; count: number }> {
  const cutoffIso = new Date(Date.now() - windowSeconds * 1000).toISOString();

  if (isUsingSupabaseBackend()) {
    const { count } = await supabaseAdmin
      .from("rate_limit_events")
      .select("id", { count: "exact", head: true })
      .eq("bucket_key", bucketKey)
      .gte("created_at", cutoffIso);

    const current = count ?? 0;
    if (current >= maxEvents) {
      return { allowed: false, count: current };
    }
    await supabaseAdmin.from("rate_limit_events").insert({ bucket_key: bucketKey });
    return { allowed: true, count: current + 1 };
  }

  const db = await readLocalDb();
  const pruneCutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  db.rate_limit_events = db.rate_limit_events.filter((e) => e.created_at >= pruneCutoff);

  const recent = db.rate_limit_events.filter(
    (e) => e.bucket_key === bucketKey && e.created_at >= cutoffIso,
  ).length;

  if (recent >= maxEvents) {
    return { allowed: false, count: recent };
  }
  db.rate_limit_events.push({ bucket_key: bucketKey, created_at: new Date().toISOString() });
  await persistLocalDb(db);
  return { allowed: true, count: recent + 1 };
}

export interface ResolvedActor {
  userId: string;
  email: string;
}

export async function resolveActorFromHeaders(headers: Headers): Promise<ResolvedActor | null> {
  const authHeader = headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    if (!isUsingSupabaseBackend()) {
      throw new Error(
        "Supabase Auth is connected — paste your SUPABASE_SERVICE_ROLE_KEY (Secret key) into Tellio/.env and restart the server to activate PostgreSQL.",
      );
    }
    const jwt = authHeader.slice(7).trim();
    const { data, error } = await supabaseAdmin.auth.getUser(jwt);
    if (!error && data.user) {
      return { userId: data.user.id, email: data.user.email ?? "" };
    }
  }

  if (!isUsingSupabaseBackend()) {
    const localToken = headers.get("x-tellio-session");
    if (localToken) {
      const verified = await verifyLocalSessionToken(localToken);
      if (verified) return verified;
    }
  }

  return null;
}

export async function registerOrSignInAccount(params: {
  mode: "signup" | "signin" | "demo";
  email: string;
  password?: string | undefined;
  displayName?: string | undefined;
}): Promise<{ sessionToken: string; userId: string; email: string; needsOnboarding: boolean }> {
  if (params.mode === "demo" && process.env["NODE_ENV"] === "production") {
    throw new Error("The demo workspace is not available in production.");
  }
  if (isUsingSupabaseBackend()) {
    throw new Error(
      "This deployment uses Supabase Auth. Ensure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set at build time and reload the page.",
    );
  }

  const cleanEmail =
    params.mode === "demo" ? "founder@mitellio.com" : params.email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("Please enter a valid email address.");
  }

  const db = await readLocalDb();

  if (params.mode === "demo") {
    const demoUser = db.users.find((u) => u.email === "founder@mitellio.com") ?? db.users[0];
    if (!demoUser) throw new Error("Demo workspace unavailable.");
    const token = await signLocalSessionToken(demoUser.id, demoUser.email);
    const prof = db.profiles.find((p) => p.id === demoUser.id);
    return {
      sessionToken: token,
      userId: demoUser.id,
      email: demoUser.email,
      needsOnboarding: !prof?.handle,
    };
  }

  const rawPassword = params.password ?? "";
  if (rawPassword.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }
  const passHash = await sha256Hex(`pw:${rawPassword}:${getSessionSecret()}`);
  const existing = db.users.find((u) => u.email === cleanEmail);

  if (params.mode === "signup") {
    if (existing) {
      throw new Error("An account with this email already exists. Try signing in instead.");
    }
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.users.push({ id: userId, email: cleanEmail, passwordHash: passHash, createdAt: now });
    db.roles.push({ user_id: userId, role: "user" });
    db.profiles.push({
      id: userId,
      handle: null,
      display_name: params.displayName?.trim() || cleanEmail.split("@")[0] || "Tellio Owner",
      bio: "",
      avatar_url: null,
      age_confirmed: false,
      plan: "free",
      theme_color: "#00C7B7",
      created_at: now,
    });
    db.notification_prefs.push({
      user_id: userId,
      push_enabled: true,
      email_enabled: true,
      digest_frequency: "instant",
      quiet_hours_start: null,
      quiet_hours_end: null,
      show_message_preview: false,
      updated_at: now,
    });
    await persistLocalDb(db);
    const sessionToken = await signLocalSessionToken(userId, cleanEmail);
    return { sessionToken, userId, email: cleanEmail, needsOnboarding: true };
  }

  if (!existing || existing.passwordHash !== passHash) {
    throw new Error("Incorrect email or password.");
  }
  const prof = db.profiles.find((p) => p.id === existing.id);
  const sessionToken = await signLocalSessionToken(existing.id, existing.email);
  return {
    sessionToken,
    userId: existing.id,
    email: existing.email,
    needsOnboarding: !prof?.handle,
  };
}

function isBootstrapAdminEmail(email: string): boolean {
  const configured = (process.env["PLATFORM_ADMIN_EMAILS"] || "")
    .split(/[,\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(email && configured.includes(email.toLowerCase()));
}

export async function getViewerState(headers: Headers) {
  const actor = await resolveActorFromHeaders(headers);
  if (!actor) return null;

  if (isUsingSupabaseBackend()) {
    if (isBootstrapAdminEmail(actor.email)) {
      await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: actor.userId, role: "admin" }, { onConflict: "user_id,role" });
    }
    const [{ data: profile }, { data: roles }, { data: memberships }, { data: prefs }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("*").eq("id", actor.userId).maybeSingle(),
        supabaseAdmin.from("user_roles").select("role").eq("user_id", actor.userId),
        supabaseAdmin.from("memberships").select("*").eq("user_id", actor.userId),
        supabaseAdmin
          .from("notification_prefs")
          .select("*")
          .eq("user_id", actor.userId)
          .maybeSingle(),
      ]);

    const orgIds = (memberships ?? []).map((m) => m.organization_id);
    const { data: orgs } =
      orgIds.length > 0
        ? await supabaseAdmin.from("organizations").select("*").in("id", orgIds)
        : { data: [] };

    return {
      userId: actor.userId,
      email: actor.email,
      storageMode: "supabase" as const,
      profile: (profile as ProfileRecord | null) ?? {
        id: actor.userId,
        handle: null,
        display_name: actor.email.split("@")[0] ?? "Owner",
        bio: "",
        avatar_url: null,
        age_confirmed: false,
        plan: "free" as PlanTier,
        theme_color: "#00C7B7",
        created_at: new Date().toISOString(),
      },
      roles: (roles ?? []).map((r) => r.role),
      organizations: (orgs ?? []).map((org) => ({
        ...(org as OrganizationRecord),
        memberRole: ((memberships ?? []).find((m) => m.organization_id === org.id)?.role ??
          "viewer") as OrgRole,
      })),
      notificationPrefs: (prefs as NotificationPrefRecord | null) ?? null,
    };
  }

  const db = await readLocalDb();
  let profile = db.profiles.find((p) => p.id === actor.userId);
  if (!profile) {
    profile = {
      id: actor.userId,
      handle: null,
      display_name: actor.email.split("@")[0] ?? "Owner",
      bio: "",
      avatar_url: null,
      age_confirmed: false,
      plan: "free",
      theme_color: "#00C7B7",
      created_at: new Date().toISOString(),
    };
    db.profiles.push(profile);
    await persistLocalDb(db);
  }

  const roles = db.roles.filter((r) => r.user_id === actor.userId).map((r) => r.role);
  if (isBootstrapAdminEmail(actor.email) && !roles.includes("admin")) {
    db.roles.push({ user_id: actor.userId, role: "admin" });
    roles.push("admin");
    await persistLocalDb(db);
  }
  const userMemberships = db.memberships.filter((m) => m.user_id === actor.userId);
  const organizations = userMemberships
    .map((m) => {
      const org = db.organizations.find((o) => o.id === m.organization_id);
      return org ? { ...org, memberRole: m.role } : null;
    })
    .filter((o): o is OrganizationRecord & { memberRole: OrgRole } => o !== null);

  const notificationPrefs = db.notification_prefs.find((n) => n.user_id === actor.userId) ?? null;

  return {
    userId: actor.userId,
    email: actor.email,
    storageMode: "local" as const,
    profile,
    roles,
    organizations,
    notificationPrefs,
  };
}

export async function checkHandleAvailability(rawHandle: string, currentUserId?: string) {
  const handle = normalizeHandle(rawHandle);
  if (!isValidHandle(handle)) {
    return {
      available: false,
      normalized: handle,
      reason:
        "Handles must be 3–30 characters (lowercase letters, numbers, hyphens, underscores) and not reserved.",
    };
  }

  if (isUsingSupabaseBackend()) {
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("handle", handle)
      .maybeSingle();
    const available = !data || data.id === currentUserId;
    return {
      available,
      normalized: handle,
      reason: available ? null : "That handle is already taken.",
    };
  }

  const db = await readLocalDb();
  const match = db.profiles.find((p) => p.handle === handle);
  const available = !match || match.id === currentUserId;
  return {
    available,
    normalized: handle,
    reason: available ? null : "That handle is already taken.",
  };
}

export async function completeOwnerOnboarding(
  headers: Headers,
  input: {
    handle: string;
    displayName: string;
    bio: string;
    ageConfirmed: boolean;
    linkSlug: string;
    linkTitle: string;
    linkPrompt: string;
    linkType: LinkType;
    allowedIdentities: IdentityMode[];
  },
) {
  const actor = await resolveActorFromHeaders(headers);
  if (!actor) throw new Error("Please sign in to complete onboarding.");
  if (!input.ageConfirmed) {
    throw new Error(
      "You must confirm you meet the minimum age requirement to create an owner profile.",
    );
  }

  const handleCheck = await checkHandleAvailability(input.handle, actor.userId);
  if (!handleCheck.available) {
    throw new Error(handleCheck.reason ?? "Handle unavailable.");
  }

  const slug = normalizeSlug(input.linkSlug || "messages");
  if (!isValidSlug(slug)) {
    throw new Error("Link slug must be 2–40 lowercase letters, numbers, or hyphens.");
  }

  const allowed: IdentityMode[] =
    input.allowedIdentities.length > 0
      ? input.allowedIdentities
      : ["anonymous", "pseudonym", "named"];

  if (isUsingSupabaseBackend()) {
    await supabaseAdmin.from("profiles").upsert({
      id: actor.userId,
      handle: handleCheck.normalized,
      display_name: input.displayName.trim() || handleCheck.normalized,
      bio: input.bio.trim().slice(0, 280),
      age_confirmed: true,
    });

    const { data: createdLink, error } = await supabaseAdmin
      .from("links")
      .insert({
        owner_id: actor.userId,
        slug,
        title: input.linkTitle.trim() || "Send me a message",
        prompt: input.linkPrompt.trim(),
        type: input.linkType,
        allowed_identities: allowed,
        access: "open",
        feed_visibility: "owner_only",
        status: "active",
      })
      .select("*")
      .single();

    if (error || !createdLink) throw new Error(error?.message ?? "Failed to create link.");

    if (input.linkType === "group_feed") {
      await supabaseAdmin.from("threads").insert({
        link_id: createdLink.id,
        type: "feed",
        public_label: createdLink.title,
        state: "open",
      });
    }

    return { handle: handleCheck.normalized, slug };
  }

  const db = await readLocalDb();
  let prof = db.profiles.find((p) => p.id === actor.userId);
  if (!prof) {
    prof = {
      id: actor.userId,
      handle: handleCheck.normalized,
      display_name: input.displayName.trim() || handleCheck.normalized,
      bio: input.bio.trim().slice(0, 280),
      avatar_url: null,
      age_confirmed: true,
      plan: "free",
      theme_color: "#00C7B7",
      created_at: new Date().toISOString(),
    };
    db.profiles.push(prof);
  } else {
    prof.handle = handleCheck.normalized;
    prof.display_name = input.displayName.trim() || handleCheck.normalized;
    prof.bio = input.bio.trim().slice(0, 280);
    prof.age_confirmed = true;
  }

  const existingLink = db.links.find((l) => l.owner_id === actor.userId && l.slug === slug);
  if (!existingLink) {
    const linkId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.links.push({
      id: linkId,
      owner_id: actor.userId,
      organization_id: null,
      form_id: null,
      slug,
      title: input.linkTitle.trim() || "Send me a message",
      prompt: input.linkPrompt.trim(),
      type: input.linkType,
      allowed_identities: allowed,
      access: "open",
      feed_visibility: "owner_only",
      status: "active",
      keyword_filters: [],
      auto_pause_limit: 60,
      default_continuity: "continue",
      responder_voice: prof.display_name,
      created_at: now,
    });
    if (input.linkType === "group_feed") {
      db.threads.push({
        id: crypto.randomUUID(),
        link_id: linkId,
        type: "feed",
        respondent_identity_id: null,
        public_label: input.linkTitle.trim() || "Group Feed",
        owner_label: null,
        state: "open",
        workflow_status: "new",
        assigned_to: null,
        category_id: null,
        tags: [],
        secret_hash: null,
        recovery_code_hash: null,
        owner_unread: 0,
        pinned: false,
        last_message_at: now,
        created_at: now,
      });
    }
  }

  await persistLocalDb(db);
  return { handle: handleCheck.normalized, slug };
}

export async function getPublicProfilePageData(rawHandle: string) {
  if (isUsingSupabaseBackend()) return pgGetPublicProfilePageData(rawHandle);
  const handle = normalizeHandle(rawHandle);
  const db = await readLocalDb();
  const profile = db.profiles.find((p) => p.handle === handle);
  if (profile) {
    const links = db.links
      .filter((l) => l.owner_id === profile.id && !l.organization_id && l.status === "active")
      .map((l) => ({
        id: l.id,
        slug: l.slug,
        title: l.title,
        prompt: l.prompt,
        type: l.type,
        allowed_identities: l.allowed_identities,
        access: l.access,
        feed_visibility: l.feed_visibility,
        status: l.status,
      }));
    return {
      ownerType: "personal" as const,
      handle: profile.handle ?? handle,
      displayName: profile.display_name,
      bio: profile.bio,
      avatarUrl: profile.avatar_url,
      brandColor: profile.theme_color || "#00C7B7",
      links,
    };
  }

  const org = db.organizations.find((o) => o.slug === handle);
  if (org) {
    const links = db.links
      .filter((l) => l.organization_id === org.id && l.status === "active")
      .map((l) => ({
        id: l.id,
        slug: l.slug,
        title: l.title,
        prompt: l.prompt,
        type: l.type,
        allowed_identities: l.allowed_identities,
        access: l.access,
        feed_visibility: l.feed_visibility,
        status: l.status,
      }));
    return {
      ownerType: "organization" as const,
      handle: org.slug,
      displayName: org.name,
      bio: org.welcome_message,
      avatarUrl: org.logo_url,
      brandColor: org.brand_color || "#00C7B7",
      links,
    };
  }

  return null;
}

export interface PublishedFeedItem {
  id: string;
  senderType: "respondent" | "owner" | "member";
  senderLabel: string;
  body: string;
  replyToId: string | null;
  pinned: boolean;
  answered: boolean;
  createdAt: string;
}

export interface PublicSenderPageContext {
  ownerType: "personal" | "organization";
  handle: string;
  ownerDisplayName: string;
  ownerBio: string;
  brandColor: string;
  link: {
    id: string;
    slug: string;
    title: string;
    prompt: string;
    type: LinkType;
    allowedIdentities: IdentityMode[];
    access: AccessMode;
    feedVisibility: FeedVisibility;
    status: "active" | "paused";
    defaultContinuity: "continue" | "new";
  };
  formTemplate: {
    id: string;
    name: string;
    description: string;
    fields: StructuredFormField[];
  } | null;
  deviceContinuity: {
    previewAlias: string;
    hasOpenPrivateThread: boolean;
  };
  publishedFeed: PublishedFeedItem[];
  challenge: HumanChallenge;
}

export async function getPublicSenderPageData(params: {
  handle: string;
  slug: string;
  cookieHeader: string | null;
}): Promise<PublicSenderPageContext | null> {
  if (isUsingSupabaseBackend()) return pgGetPublicSenderPageData(params);
  const cleanHandle = normalizeHandle(params.handle);
  const cleanSlug = normalizeSlug(params.slug);
  const rawDeviceToken = parseCookieValue(params.cookieHeader, "tellio_device");
  const challenge = await createHumanChallenge();

  const db = await readLocalDb();
  const profile = db.profiles.find((p) => p.handle === cleanHandle);
  const org = !profile ? db.organizations.find((o) => o.slug === cleanHandle) : undefined;

  if (!profile && !org) return null;

  const link = db.links.find((l) =>
    profile
      ? l.owner_id === profile.id && !l.organization_id && l.slug === cleanSlug
      : l.organization_id === org!.id && l.slug === cleanSlug,
  );

  if (!link) return null;

  const formTemplate = link.form_id
    ? (db.form_templates.find((f) => f.id === link.form_id) ?? null)
    : null;

  let previewAlias = "Blue Fox";
  let hasOpenPrivateThread = false;

  if (rawDeviceToken) {
    const scopedHash = await sha256Hex(`${link.id}:${rawDeviceToken}`);
    previewAlias = generateAliasFromHex(scopedHash);
    const existingIdentity = db.respondent_identities.find(
      (i) => i.link_id === link.id && i.device_token_hash === scopedHash,
    );
    if (existingIdentity) {
      previewAlias = existingIdentity.alias;
      hasOpenPrivateThread = db.threads.some(
        (t) =>
          t.link_id === link.id &&
          t.type === "private" &&
          t.respondent_identity_id === existingIdentity.id &&
          (t.state === "open" || t.state === "pending"),
      );
    }
  } else {
    previewAlias = generateAliasFromHex(await sha256Hex(`${link.id}:preview`));
  }

  let publishedFeed: PublishedFeedItem[] = [];
  if (link.type === "group_feed" && link.feed_visibility === "curated") {
    const feedThread = db.threads.find((t) => t.link_id === link.id && t.type === "feed");
    if (feedThread) {
      publishedFeed = db.messages
        .filter((m) => m.thread_id === feedThread.id && m.state === "published" && !m.deleted_at)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((m) => {
          const ident = m.identity_id
            ? db.respondent_identities.find((i) => i.id === m.identity_id)
            : undefined;
          const senderLabel =
            m.sender_type === "respondent"
              ? ident
                ? formatIdentityLabel(ident.identity_mode, ident.alias, ident.display_name)
                : "Anonymous"
              : m.responder_label || (profile ? profile.display_name : org!.name);
          return {
            id: m.id,
            senderType: m.sender_type,
            senderLabel,
            body: m.body,
            replyToId: m.reply_to_id,
            pinned: m.pinned,
            answered: m.answered,
            createdAt: m.created_at,
          };
        });
    }
  }

  return {
    ownerType: profile ? "personal" : "organization",
    handle: cleanHandle,
    ownerDisplayName: profile ? profile.display_name : org!.name,
    ownerBio: profile ? profile.bio : org!.welcome_message,
    brandColor: profile ? profile.theme_color : org!.brand_color,
    link: {
      id: link.id,
      slug: link.slug,
      title: link.title,
      prompt: link.prompt,
      type: link.type,
      allowedIdentities: link.allowed_identities,
      access: link.access,
      feedVisibility: link.feed_visibility,
      status: link.status,
      defaultContinuity: link.default_continuity,
    },
    formTemplate: formTemplate
      ? {
          id: formTemplate.id,
          name: formTemplate.name,
          description: formTemplate.description,
          fields: formTemplate.fields,
        }
      : null,
    deviceContinuity: {
      previewAlias,
      hasOpenPrivateThread,
    },
    publishedFeed,
    challenge,
  };
}

export interface SubmitRespondentMessageResult {
  ok: true;
  deviceTokenToSet: string | null;
  threadType: "private" | "feed";
  threadState: "pending" | "open";
  moderationState: "visible" | "pending_review" | "hidden";
  aliasAssigned: string;
  privateThreadSecret: string | null;
  recoveryCodeDisplay: string | null;
  continuedExistingThread: boolean;
  selfHarmSupport: boolean;
}

export async function submitRespondentMessage(params: {
  headers: Headers;
  handle: string;
  slug: string;
  identityMode: IdentityMode;
  displayName?: string | undefined;
  body: string;
  continuityMode: "continue" | "new";
  formAnswers?: StructuredFormAnswers | undefined;
  challengeToken: string;
  challengeAnswer: string;
  turnstileResponse?: string | undefined;
  idempotencyKey: string;
}): Promise<SubmitRespondentMessageResult> {
  if (isUsingSupabaseBackend()) return pgSubmitRespondentMessage(params);
  const cleanBody = params.body.trim();
  if (cleanBody.length < 1 || cleanBody.length > 2000) {
    throw new Error("Message must be between 1 and 2,000 characters.");
  }

  const passedChallenge = await verifyHumanChallenge(
    params.challengeToken,
    params.challengeAnswer,
    params.turnstileResponse,
  );
  if (!passedChallenge) {
    throw new Error("Please complete the spam check correctly and try again.");
  }

  const catalog = await getPublicPlatformCatalog();
  const netHint = extractAnonymousNetworkHint(params.headers);
  const ipBucket = await hashRateLimitBucket("send_ip", netHint);
  const ipLimit = await checkAndRecordRateLimit(ipBucket, catalog.settings.rate_limit_ip_5m, 300);
  if (!ipLimit.allowed) {
    throw new Error(
      "Too many messages sent recently. Please wait a few minutes before sending again.",
    );
  }

  const db = await readLocalDb();
  const cleanHandle = normalizeHandle(params.handle);
  const cleanSlug = normalizeSlug(params.slug);
  const profile = db.profiles.find((p) => p.handle === cleanHandle);
  const org = !profile ? db.organizations.find((o) => o.slug === cleanHandle) : undefined;
  if (!profile && !org) throw new Error("Destination profile not found.");

  const link = db.links.find((l) =>
    profile
      ? l.owner_id === profile.id && !l.organization_id && l.slug === cleanSlug
      : l.organization_id === org!.id && l.slug === cleanSlug,
  );
  if (!link) throw new Error("This link could not be found.");
  if (link.status !== "active") {
    throw new Error("This link is currently paused by its owner and not accepting new messages.");
  }

  const linkFloodBucket = await hashRateLimitBucket(`link_flood:${link.id}`, "global");
  const linkFlood = await checkAndRecordRateLimit(linkFloodBucket, link.auto_pause_limit, 3600);
  if (!linkFlood.allowed) {
    link.status = "paused";
    await persistLocalDb(db);
    throw new Error(
      "This link reached its hourly flood threshold and has been automatically paused.",
    );
  }

  const identityValidation = validateIdentityChoice({
    mode: params.identityMode,
    displayName: params.displayName,
    allowedIdentities: link.allowed_identities,
    access: link.access,
  });
  if (!identityValidation.ok) {
    throw new Error(identityValidation.error);
  }

  let validatedForm: StructuredFormAnswers | null = null;
  if (link.form_id) {
    const formTpl = db.form_templates.find((f) => f.id === link.form_id);
    if (formTpl) {
      const formCheck = validateStructuredFormAnswers(formTpl.fields, params.formAnswers);
      if (!formCheck.ok) throw new Error(formCheck.error);
      if (Object.keys(formCheck.sanitized).length > 0) {
        validatedForm = formCheck.sanitized;
      }
    }
  }

  const cookieHeader = params.headers.get("cookie");
  const existingCookieToken = parseCookieValue(cookieHeader, "tellio_device");
  const deviceToken = existingCookieToken || randomHex(24);
  const deviceTokenToSet = existingCookieToken ? null : deviceToken;

  const scopedDeviceHash = await sha256Hex(`${link.id}:${deviceToken}`);
  const deviceBucket = await hashRateLimitBucket(`send_dev:${link.id}`, scopedDeviceHash);
  const devLimit = await checkAndRecordRateLimit(
    deviceBucket,
    catalog.settings.rate_limit_device_5m,
    300,
  );
  if (!devLimit.allowed) {
    throw new Error(
      "Slow down slightly — you've sent several messages on this link in the last few minutes.",
    );
  }

  let identity = db.respondent_identities.find(
    (i) => i.link_id === link.id && i.device_token_hash === scopedDeviceHash,
  );
  if (identity?.blocked) {
    throw new Error("You can no longer send messages on this link.");
  }

  const now = new Date().toISOString();
  if (!identity) {
    identity = {
      id: crypto.randomUUID(),
      link_id: link.id,
      device_token_hash: scopedDeviceHash,
      alias: generateAliasFromHex(scopedDeviceHash),
      display_name: identityValidation.cleanName,
      identity_mode: params.identityMode,
      blocked: false,
      created_at: now,
    };
    db.respondent_identities.push(identity);
  } else {
    identity.identity_mode = params.identityMode;
    identity.display_name = identityValidation.cleanName;
  }

  const existingIdem = db.messages.find((m) => m.idempotency_key === params.idempotencyKey);
  if (existingIdem) {
    return {
      ok: true,
      deviceTokenToSet,
      threadType: link.type === "group_feed" ? "feed" : "private",
      threadState: "open",
      moderationState: existingIdem.state === "published" ? "visible" : existingIdem.state,
      aliasAssigned: identity.alias,
      privateThreadSecret: null,
      recoveryCodeDisplay: null,
      continuedExistingThread: true,
      selfHarmSupport: containsSelfHarmSignal(cleanBody),
    };
  }

  const combinedKeywords = [...catalog.settings.global_blocked_keywords, ...link.keyword_filters];
  const modResult = evaluateMessageModeration(cleanBody, combinedKeywords);
  const selfHarmSupport = containsSelfHarmSignal(cleanBody);
  const publicLabel = formatIdentityLabel(
    identity.identity_mode,
    identity.alias,
    identity.display_name,
  );

  let targetThread: ThreadRecord | undefined;
  let privateThreadSecret: string | null = null;
  let recoveryCodeDisplay: string | null = null;
  let continuedExistingThread = false;

  if (link.type === "group_feed") {
    targetThread = db.threads.find((t) => t.link_id === link.id && t.type === "feed");
    if (!targetThread) {
      targetThread = {
        id: crypto.randomUUID(),
        link_id: link.id,
        type: "feed",
        respondent_identity_id: null,
        public_label: link.title,
        owner_label: null,
        state: "open",
        workflow_status: "new",
        assigned_to: null,
        category_id: null,
        tags: [],
        secret_hash: null,
        recovery_code_hash: null,
        owner_unread: 0,
        pinned: false,
        last_message_at: now,
        created_at: now,
      };
      db.threads.push(targetThread);
    }
  } else {
    if (params.continuityMode === "continue") {
      targetThread = db.threads
        .filter(
          (t) =>
            t.link_id === link.id &&
            t.type === "private" &&
            t.respondent_identity_id === identity!.id &&
            (t.state === "open" || t.state === "pending"),
        )
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))[0];
    }

    if (targetThread) {
      continuedExistingThread = true;
      targetThread.public_label = publicLabel;
    } else {
      privateThreadSecret = randomHex(20);
      const recovery = generateRecoveryCode();
      recoveryCodeDisplay = recovery.display;
      const orgCategories = link.organization_id
        ? db.categories.filter((c) => c.organization_id === link.organization_id)
        : [];
      const suggestedCat = suggestCategoryByKeywords(cleanBody, orgCategories);

      targetThread = {
        id: crypto.randomUUID(),
        link_id: link.id,
        type: "private",
        respondent_identity_id: identity.id,
        public_label: publicLabel,
        owner_label: null,
        state: link.access === "approval_first" ? "pending" : "open",
        workflow_status: "new",
        assigned_to: null,
        category_id: suggestedCat,
        tags: [],
        secret_hash: await sha256Hex(privateThreadSecret),
        recovery_code_hash: await sha256Hex(recovery.normalized),
        owner_unread: 0,
        pinned: false,
        last_message_at: now,
        created_at: now,
      };
      db.threads.push(targetThread);
    }
  }

  targetThread.last_message_at = now;
  targetThread.owner_unread += 1;

  db.messages.push({
    id: crypto.randomUUID(),
    thread_id: targetThread.id,
    sender_type: "respondent",
    responder_label: null,
    identity_id: identity.id,
    body: cleanBody,
    form_response: validatedForm,
    reply_to_id: null,
    state: modResult.state,
    pinned: false,
    answered: false,
    moderation_score: modResult.score,
    deleted_at: null,
    idempotency_key: params.idempotencyKey,
    created_at: now,
  });

  await persistLocalDb(db);

  const ownerUser = db.users.find((u) => u.id === link.owner_id);
  const ownerPrefs = db.notification_prefs.find((p) => p.user_id === link.owner_id);

  if (link.organization_id) {
    const orgRules = db.escalation_rules.filter((r) => r.organization_id === link.organization_id);
    const triggered = matchEscalationRules(cleanBody, orgRules);
    for (const rule of triggered) {
      for (const email of rule.notify_emails) {
        void dispatchOwnerNotification({
          recipientEmail: email,
          recipientName: org?.name ?? "Team",
          linkTitle: link.title,
          deepLinkPath: `/app/org/${org?.slug ?? ""}`,
          showPreview: false,
          isUrgentEscalation: true,
          escalationRuleName: rule.name,
        });
      }
    }
  } else if (ownerUser && (!ownerPrefs || ownerPrefs.email_enabled)) {
    void dispatchOwnerNotification({
      recipientEmail: ownerUser.email,
      recipientName: profile?.display_name ?? "Owner",
      linkTitle: link.title,
      deepLinkPath: "/app/inbox",
      showPreview: Boolean(ownerPrefs?.show_message_preview),
      previewSnippet: cleanBody,
    });
  }

  void notifyOwnerPush(db, link.owner_id, link.title);

  return {
    ok: true,
    deviceTokenToSet,
    threadType: targetThread.type,
    threadState: targetThread.state === "pending" ? "pending" : "open",
    moderationState: modResult.state,
    aliasAssigned: identity.alias,
    privateThreadSecret,
    recoveryCodeDisplay,
    continuedExistingThread,
    selfHarmSupport,
  };
}

async function findPrivateThreadByToken(
  db: LocalDatabaseState,
  token: string,
  lookupBy: "secret" | "recovery",
): Promise<ThreadRecord | null> {
  if (lookupBy === "secret") {
    const hash = await sha256Hex(token.trim());
    return db.threads.find((t) => t.type === "private" && t.secret_hash === hash) ?? null;
  }
  const normalized = normalizeRecoveryCode(token);
  if (normalized.length < 6) return null;
  const hash = await sha256Hex(normalized);
  return db.threads.find((t) => t.type === "private" && t.recovery_code_hash === hash) ?? null;
}

export async function getRespondentPrivateThread(params: {
  headers: Headers;
  token: string;
  lookupBy: "secret" | "recovery";
}) {
  if (isUsingSupabaseBackend()) return pgGetRespondentPrivateThread(params);
  const netHint = extractAnonymousNetworkHint(params.headers);
  const rl = await checkAndRecordRateLimit(
    await hashRateLimitBucket("thread_lookup", netHint),
    30,
    300,
  );
  if (!rl.allowed) {
    throw new Error("Too many lookup attempts. Please wait a moment and try again.");
  }

  const db = await readLocalDb();
  const thread = await findPrivateThreadByToken(db, params.token, params.lookupBy);
  if (!thread) return null;

  const link = db.links.find((l) => l.id === thread.link_id);
  if (!link) return null;

  const profile = db.profiles.find((p) => p.id === link.owner_id);
  const org = link.organization_id
    ? db.organizations.find((o) => o.id === link.organization_id)
    : undefined;
  const identity = thread.respondent_identity_id
    ? db.respondent_identities.find((i) => i.id === thread.respondent_identity_id)
    : undefined;

  const messages = db.messages
    .filter((m) => m.thread_id === thread.id && m.state !== "hidden")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((m) => ({
      id: m.id,
      senderType: m.sender_type,
      senderLabel:
        m.sender_type === "respondent"
          ? thread.public_label || identity?.alias || "You"
          : m.responder_label ||
            (org ? link.responder_voice || org.name : profile?.display_name || "Owner"),
      body: m.deleted_at ? "Message deleted by sender." : m.body,
      deleted: Boolean(m.deleted_at),
      formResponse: m.form_response,
      createdAt: m.created_at,
    }));

  return {
    threadId: thread.id,
    state: thread.state === "blocked" ? "closed" : thread.state,
    respondentLabel: thread.public_label || identity?.alias || "Anonymous",
    ownerDisplayName: org ? org.name : (profile?.display_name ?? "Owner"),
    ownerHandle: org ? org.slug : (profile?.handle ?? ""),
    brandColor: org ? org.brand_color : (profile?.theme_color ?? "#00C7B7"),
    linkTitle: link.title,
    linkSlug: link.slug,
    messages,
  };
}

export async function replyAsRespondentInThread(params: {
  headers: Headers;
  token: string;
  lookupBy: "secret" | "recovery";
  body: string;
  idempotencyKey: string;
}) {
  if (isUsingSupabaseBackend()) return pgReplyAsRespondentInThread(params);
  const cleanBody = params.body.trim();
  if (cleanBody.length < 1 || cleanBody.length > 2000) {
    throw new Error("Message must be between 1 and 2,000 characters.");
  }

  const netHint = extractAnonymousNetworkHint(params.headers);
  const rl = await checkAndRecordRateLimit(
    await hashRateLimitBucket("thread_reply", netHint),
    20,
    300,
  );
  if (!rl.allowed) {
    throw new Error("Please wait a moment before sending another message.");
  }

  const db = await readLocalDb();
  const thread = await findPrivateThreadByToken(db, params.token, params.lookupBy);
  if (!thread) throw new Error("Thread not found.");
  if (thread.state === "closed" || thread.state === "blocked") {
    throw new Error("This conversation has been closed and is no longer accepting replies.");
  }

  const link = db.links.find((l) => l.id === thread.link_id);
  if (!link || link.status !== "active") {
    throw new Error("This link is currently paused.");
  }

  const identity = thread.respondent_identity_id
    ? db.respondent_identities.find((i) => i.id === thread.respondent_identity_id)
    : undefined;
  if (identity?.blocked) {
    throw new Error("You can no longer send messages on this link.");
  }

  const existingIdem = db.messages.find((m) => m.idempotency_key === params.idempotencyKey);
  if (existingIdem) {
    return { ok: true, selfHarmSupport: containsSelfHarmSignal(cleanBody) };
  }

  const mod = evaluateMessageModeration(cleanBody, link.keyword_filters);
  const now = new Date().toISOString();

  db.messages.push({
    id: crypto.randomUUID(),
    thread_id: thread.id,
    sender_type: "respondent",
    responder_label: null,
    identity_id: identity?.id ?? null,
    body: cleanBody,
    form_response: null,
    reply_to_id: null,
    state: mod.state,
    pinned: false,
    answered: false,
    moderation_score: mod.score,
    deleted_at: null,
    idempotency_key: params.idempotencyKey,
    created_at: now,
  });

  thread.last_message_at = now;
  thread.owner_unread += 1;
  if (thread.workflow_status === "resolved") {
    thread.workflow_status = "in_progress";
  }

  await persistLocalDb(db);
  return { ok: true, selfHarmSupport: containsSelfHarmSignal(cleanBody) };
}

export async function deleteRespondentOwnMessage(params: {
  token: string;
  lookupBy: "secret" | "recovery";
  messageId: string;
}) {
  if (isUsingSupabaseBackend()) return pgDeleteRespondentOwnMessage(params);
  const db = await readLocalDb();
  const thread = await findPrivateThreadByToken(db, params.token, params.lookupBy);
  if (!thread) throw new Error("Thread not found.");

  const msg = db.messages.find(
    (m) => m.id === params.messageId && m.thread_id === thread.id && m.sender_type === "respondent",
  );
  if (!msg) throw new Error("Message not found.");

  msg.deleted_at = new Date().toISOString();
  msg.body = "Message deleted by sender.";
  await persistLocalDb(db);
  return { ok: true };
}

export async function getOwnerDashboardData(headers: Headers) {
  if (isUsingSupabaseBackend()) return pgGetOwnerDashboardData(headers);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const personalLinks = db.links
    .filter((l) => l.owner_id === viewer.userId && !l.organization_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const linkIds = new Set(personalLinks.map((l) => l.id));
  const threads = db.threads
    .filter((t) => linkIds.has(t.link_id))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.last_message_at.localeCompare(a.last_message_at);
    });

  const enrichedThreads = threads.map((t) => {
    const link = personalLinks.find((l) => l.id === t.link_id)!;
    const threadMessages = db.messages
      .filter((m) => m.thread_id === t.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const lastMsg = threadMessages.at(-1);
    const identity = t.respondent_identity_id
      ? db.respondent_identities.find((i) => i.id === t.respondent_identity_id)
      : undefined;

    return {
      id: t.id,
      linkId: t.link_id,
      linkTitle: link.title,
      linkSlug: link.slug,
      type: t.type,
      publicLabel: t.public_label || identity?.alias || "Anonymous",
      ownerLabel: t.owner_label,
      identityMode: identity?.identity_mode ?? "anonymous",
      senderBlocked: Boolean(identity?.blocked),
      state: t.state,
      ownerUnread: t.owner_unread,
      pinned: t.pinned,
      lastMessageAt: t.last_message_at,
      messageCount: threadMessages.length,
      flaggedCount: threadMessages.filter((m) => m.state === "pending_review").length,
      previewBody: lastMsg
        ? lastMsg.deleted_at
          ? "Message deleted"
          : lastMsg.body
        : "No messages yet",
      messages: threadMessages.map((m) => {
        const msgIdent = m.identity_id
          ? db.respondent_identities.find((i) => i.id === m.identity_id)
          : undefined;
        return {
          id: m.id,
          senderType: m.sender_type,
          senderLabel:
            m.sender_type === "respondent"
              ? msgIdent
                ? formatIdentityLabel(msgIdent.identity_mode, msgIdent.alias, msgIdent.display_name)
                : t.public_label || "Anonymous"
              : m.responder_label || viewer.profile.display_name,
          body: m.deleted_at ? "Message deleted by sender." : m.body,
          deleted: Boolean(m.deleted_at),
          replyToId: m.reply_to_id,
          state: m.state,
          pinned: m.pinned,
          answered: m.answered,
          moderationScore: m.moderation_score,
          formResponse: m.form_response,
          createdAt: m.created_at,
        };
      }),
    };
  });

  const linksSummary = personalLinks.map((l) => {
    const lThreads = enrichedThreads.filter((t) => t.linkId === l.id);
    const totalMessages = lThreads.reduce((acc, t) => acc + t.messageCount, 0);
    const unread = lThreads.reduce((acc, t) => acc + t.ownerUnread, 0);
    return {
      ...l,
      threadCount: lThreads.length,
      totalMessages,
      unreadCount: unread,
    };
  });

  return {
    viewer,
    links: linksSummary,
    threads: enrichedThreads,
    totalUnread: enrichedThreads.reduce((sum, t) => sum + t.ownerUnread, 0),
  };
}

export async function saveOwnerLink(
  headers: Headers,
  input: {
    linkId?: string | undefined;
    organizationId?: string | null | undefined;
    slug: string;
    title: string;
    prompt: string;
    type: LinkType;
    allowedIdentities: IdentityMode[];
    access: AccessMode;
    feedVisibility: FeedVisibility;
    keywordFiltersRaw: string;
    autoPauseLimit: number;
    defaultContinuity: "continue" | "new";
    responderVoice?: string | undefined;
    formId?: string | null | undefined;
  },
) {
  if (isUsingSupabaseBackend()) return pgSaveOwnerLink(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const slug = normalizeSlug(input.slug);
  if (!isValidSlug(slug)) {
    throw new Error("Slug must be 2–40 lowercase letters, numbers, or hyphens.");
  }

  let effectivePlan = viewer.profile.plan || "free";
  if (input.organizationId) {
    const member = db.memberships.find(
      (m) => m.organization_id === input.organizationId && m.user_id === viewer.userId,
    );
    if (!member || member.role !== "admin") {
      throw new Error("Only organization admins can create or edit workspace links.");
    }
    effectivePlan = "business";
  }

  const caps = await getPlanEntitlements(effectivePlan);
  if (!input.linkId && !input.organizationId) {
    const currentCount = db.links.filter(
      (l) => l.owner_id === viewer.userId && !l.organization_id,
    ).length;
    if (currentCount >= caps.maxPersonalLinks) {
      throw new Error(
        `Your ${effectivePlan.toUpperCase()} plan supports up to ${caps.maxPersonalLinks} personal link(s). Upgrade your plan in Settings to create more.`,
      );
    }
  }

  const access: AccessMode =
    !caps.allowsApprovalAndNamedModes && input.access !== "open" ? "open" : input.access;
  const feedVisibility: FeedVisibility =
    !caps.allowsCuratedFeed && input.feedVisibility === "curated"
      ? "owner_only"
      : input.feedVisibility;

  const keywords = parseKeywordInput(input.keywordFiltersRaw);
  const allowed: IdentityMode[] =
    input.allowedIdentities.length > 0
      ? input.allowedIdentities
      : ["anonymous", "pseudonym", "named"];

  if (input.linkId) {
    const existing = db.links.find((l) => l.id === input.linkId);
    if (!existing) throw new Error("Link not found.");
    if (!input.organizationId && existing.owner_id !== viewer.userId) {
      throw new Error("Forbidden");
    }

    const duplicate = db.links.find(
      (l) =>
        l.id !== existing.id &&
        (input.organizationId
          ? l.organization_id === input.organizationId
          : l.owner_id === viewer.userId && !l.organization_id) &&
        l.slug === slug,
    );
    if (duplicate) throw new Error("You already have another link with that slug.");

    existing.slug = slug;
    existing.title = input.title.trim() || "Send me a message";
    existing.prompt = input.prompt.trim();
    existing.type = input.type;
    existing.allowed_identities = allowed;
    existing.access = access;
    existing.feed_visibility = feedVisibility;
    existing.keyword_filters = keywords;
    existing.auto_pause_limit = Math.max(5, Math.min(10000, input.autoPauseLimit || 60));
    existing.default_continuity = input.defaultContinuity;
    existing.form_id = input.formId ?? null;
    if (input.responderVoice) existing.responder_voice = input.responderVoice.trim();

    if (input.organizationId) {
      db.audit_logs.unshift({
        id: crypto.randomUUID(),
        organization_id: input.organizationId,
        actor_user_id: viewer.userId,
        actor_label: viewer.profile.display_name,
        action: "link.updated",
        target_type: "link",
        target_id: existing.id,
        metadata: { slug: existing.slug },
        created_at: new Date().toISOString(),
      });
    }

    await persistLocalDb(db);
    return existing;
  }

  const duplicate = db.links.find(
    (l) =>
      (input.organizationId
        ? l.organization_id === input.organizationId
        : l.owner_id === viewer.userId && !l.organization_id) && l.slug === slug,
  );
  if (duplicate) throw new Error("A link with that slug already exists.");

  const now = new Date().toISOString();
  const created: LinkRecord = {
    id: crypto.randomUUID(),
    owner_id: viewer.userId,
    organization_id: input.organizationId ?? null,
    form_id: input.formId ?? null,
    slug,
    title: input.title.trim() || "Send me a message",
    prompt: input.prompt.trim(),
    type: input.type,
    allowed_identities: allowed,
    access,
    feed_visibility: feedVisibility,
    status: "active",
    keyword_filters: keywords,
    auto_pause_limit: Math.max(5, Math.min(10000, input.autoPauseLimit || 60)),
    default_continuity: input.defaultContinuity,
    responder_voice: input.responderVoice?.trim() || viewer.profile.display_name,
    created_at: now,
  };
  db.links.push(created);

  if (created.type === "group_feed") {
    db.threads.push({
      id: crypto.randomUUID(),
      link_id: created.id,
      type: "feed",
      respondent_identity_id: null,
      public_label: created.title,
      owner_label: null,
      state: "open",
      workflow_status: "new",
      assigned_to: null,
      category_id: null,
      tags: [],
      secret_hash: null,
      recovery_code_hash: null,
      owner_unread: 0,
      pinned: false,
      last_message_at: now,
      created_at: now,
    });
  }

  if (input.organizationId) {
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "link.created",
      target_type: "link",
      target_id: created.id,
      metadata: { slug: created.slug, type: created.type },
      created_at: now,
    });
  }

  await persistLocalDb(db);
  return created;
}

export async function setLinkStatus(headers: Headers, linkId: string, status: "active" | "paused") {
  if (isUsingSupabaseBackend()) return pgSetLinkStatus(headers, linkId, status);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  const db = await readLocalDb();
  const link = db.links.find((l) => l.id === linkId);
  if (!link) throw new Error("Link not found.");

  if (link.organization_id) {
    const member = db.memberships.find(
      (m) => m.organization_id === link.organization_id && m.user_id === viewer.userId,
    );
    if (!member || member.role !== "admin") throw new Error("Admin permission required.");
  } else if (link.owner_id !== viewer.userId) {
    throw new Error("Forbidden");
  }

  link.status = status;
  await persistLocalDb(db);
  return { ok: true, status };
}

function canAccessLink(
  db: LocalDatabaseState,
  link: LinkRecord,
  userId: string,
  allowedOrgRoles: OrgRole[] = ["admin", "responder"],
): boolean {
  if (!link.organization_id) {
    return link.owner_id === userId;
  }
  const m = db.memberships.find(
    (mem) => mem.organization_id === link.organization_id && mem.user_id === userId,
  );
  return Boolean(m && allowedOrgRoles.includes(m.role));
}

export async function markThreadRead(headers: Headers, threadId: string) {
  if (isUsingSupabaseBackend()) return pgMarkThreadRead(headers, threadId);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  const db = await readLocalDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread) return { ok: false };
  const link = db.links.find((l) => l.id === thread.link_id);
  if (!link || !canAccessLink(db, link, viewer.userId, ["admin", "responder", "viewer"])) {
    throw new Error("Forbidden");
  }
  if (thread.owner_unread > 0) {
    thread.owner_unread = 0;
    await persistLocalDb(db);
  }
  return { ok: true };
}

export async function postOwnerOrMemberReply(
  headers: Headers,
  input: {
    threadId: string;
    body: string;
    replyToId?: string | null;
    publishInFeed?: boolean;
    responderVoiceOverride?: string;
  },
) {
  if (isUsingSupabaseBackend()) return pgPostOwnerOrMemberReply(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const cleanBody = input.body.trim();
  if (cleanBody.length < 1 || cleanBody.length > 2000) {
    throw new Error("Reply must be between 1 and 2,000 characters.");
  }

  const db = await readLocalDb();
  const thread = db.threads.find((t) => t.id === input.threadId);
  if (!thread) throw new Error("Thread not found.");
  const link = db.links.find((l) => l.id === thread.link_id);
  if (!link || !canAccessLink(db, link, viewer.userId, ["admin", "responder"])) {
    throw new Error("You do not have responder access to this thread.");
  }

  const now = new Date().toISOString();
  const isOrg = Boolean(link.organization_id);
  const responderLabel =
    input.responderVoiceOverride?.trim() ||
    (isOrg ? link.responder_voice : viewer.profile.display_name);

  const shouldPublish = Boolean(input.publishInFeed && thread.type === "feed");

  if (input.replyToId) {
    const parent = db.messages.find((m) => m.id === input.replyToId && m.thread_id === thread.id);
    if (parent) {
      parent.answered = true;
      if (shouldPublish) parent.state = "published";
    }
  }

  const msg: MessageRecord = {
    id: crypto.randomUUID(),
    thread_id: thread.id,
    sender_type: isOrg ? "member" : "owner",
    responder_label: responderLabel,
    identity_id: null,
    body: cleanBody,
    form_response: null,
    reply_to_id: input.replyToId ?? null,
    state: shouldPublish ? "published" : "visible",
    pinned: false,
    answered: false,
    moderation_score: 0,
    deleted_at: null,
    idempotency_key: null,
    created_at: now,
  };
  db.messages.push(msg);

  thread.last_message_at = now;
  thread.owner_unread = 0;
  if (thread.state === "pending") {
    thread.state = "open";
  }
  if (thread.workflow_status === "new") {
    thread.workflow_status = "in_progress";
  }

  if (link.organization_id) {
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: link.organization_id,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "thread.replied",
      target_type: "thread",
      target_id: thread.id,
      metadata: { responderVoice: responderLabel },
      created_at: now,
    });
  }

  await persistLocalDb(db);
  return msg;
}

export async function updateThreadControls(
  headers: Headers,
  input: {
    threadId: string;
    action:
      | "accept"
      | "decline"
      | "close"
      | "reopen"
      | "pin"
      | "unpin"
      | "rename"
      | "block_sender"
      | "unblock_sender"
      | "triage";
    ownerLabel?: string;
    workflowStatus?: WorkflowStatus;
    categoryId?: string | null;
    assignedTo?: string | null;
    tagsRaw?: string;
  },
) {
  if (isUsingSupabaseBackend()) return pgUpdateThreadControls(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const thread = db.threads.find((t) => t.id === input.threadId);
  if (!thread) throw new Error("Thread not found.");
  const link = db.links.find((l) => l.id === thread.link_id);
  if (!link || !canAccessLink(db, link, viewer.userId, ["admin", "responder"])) {
    throw new Error("Forbidden");
  }

  switch (input.action) {
    case "accept":
      thread.state = "open";
      break;
    case "decline":
    case "close":
      thread.state = "closed";
      break;
    case "reopen":
      thread.state = "open";
      break;
    case "pin":
      thread.pinned = true;
      break;
    case "unpin":
      thread.pinned = false;
      break;
    case "rename":
      thread.owner_label = input.ownerLabel?.trim() ? input.ownerLabel.trim().slice(0, 80) : null;
      break;
    case "block_sender": {
      thread.state = "blocked";
      if (thread.respondent_identity_id) {
        const ident = db.respondent_identities.find((i) => i.id === thread.respondent_identity_id);
        if (ident) ident.blocked = true;
      }
      break;
    }
    case "unblock_sender": {
      thread.state = "open";
      if (thread.respondent_identity_id) {
        const ident = db.respondent_identities.find((i) => i.id === thread.respondent_identity_id);
        if (ident) ident.blocked = false;
      }
      break;
    }
    case "triage": {
      if (input.workflowStatus) thread.workflow_status = input.workflowStatus;
      if (input.categoryId !== undefined) thread.category_id = input.categoryId || null;
      if (input.assignedTo !== undefined) thread.assigned_to = input.assignedTo || null;
      if (input.tagsRaw !== undefined) {
        thread.tags = parseKeywordInput(input.tagsRaw).slice(0, 10);
      }
      break;
    }
  }

  if (link.organization_id) {
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: link.organization_id,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: `thread.${input.action}`,
      target_type: "thread",
      target_id: thread.id,
      metadata: {
        workflowStatus: thread.workflow_status,
        categoryId: thread.category_id,
        assignedTo: thread.assigned_to,
      },
      created_at: new Date().toISOString(),
    });
  }

  await persistLocalDb(db);
  return { ok: true };
}

export async function updateMessageControls(
  headers: Headers,
  input: {
    messageId: string;
    action: "approve" | "hide" | "publish" | "unpublish" | "pin" | "unpin" | "toggle_answered";
  },
) {
  if (isUsingSupabaseBackend()) return pgUpdateMessageControls(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const msg = db.messages.find((m) => m.id === input.messageId);
  if (!msg) throw new Error("Message not found.");
  const thread = db.threads.find((t) => t.id === msg.thread_id);
  const link = thread ? db.links.find((l) => l.id === thread.link_id) : undefined;
  if (!link || !canAccessLink(db, link, viewer.userId, ["admin", "responder"])) {
    throw new Error("Forbidden");
  }

  switch (input.action) {
    case "approve":
      msg.state = "visible";
      break;
    case "hide":
      msg.state = "hidden";
      break;
    case "publish":
      msg.state = "published";
      break;
    case "unpublish":
      msg.state = "visible";
      break;
    case "pin":
      msg.pinned = true;
      break;
    case "unpin":
      msg.pinned = false;
      break;
    case "toggle_answered":
      msg.answered = !msg.answered;
      break;
  }

  await persistLocalDb(db);
  return { ok: true };
}

export async function submitAbuseReport(
  headers: Headers,
  input: { messageId: string; reason: string },
) {
  if (isUsingSupabaseBackend()) return pgSubmitAbuseReport(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 3) throw new Error("Please select or describe a reason for reporting.");

  const db = await readLocalDb();
  const msg = db.messages.find((m) => m.id === input.messageId);
  if (!msg) throw new Error("Message not found.");

  db.reports.unshift({
    id: crypto.randomUUID(),
    message_id: msg.id,
    reporter_id: viewer.userId,
    reason: cleanReason.slice(0, 400),
    message_snapshot: msg.body,
    status: "open",
    created_at: new Date().toISOString(),
  });

  await persistLocalDb(db);
  return { ok: true };
}

export async function updateOwnerSettings(
  headers: Headers,
  input: {
    displayName: string;
    bio: string;
    themeColor: string;
    plan: string;
    pushEnabled: boolean;
    emailEnabled: boolean;
    digestFrequency: "instant" | "daily" | "weekly" | "off";
    showMessagePreview: boolean;
  },
) {
  if (isUsingSupabaseBackend()) return pgUpdateOwnerSettings(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const prof = db.profiles.find((p) => p.id === viewer.userId);
  if (prof) {
    prof.display_name = input.displayName.trim().slice(0, 80) || prof.display_name;
    prof.bio = input.bio.trim().slice(0, 280);
    prof.theme_color = /^#[0-9a-fA-F]{6}$/.test(input.themeColor) ? input.themeColor : "#00C7B7";
    if (!isBillingEnforced()) prof.plan = input.plan;
  }

  let prefs = db.notification_prefs.find((n) => n.user_id === viewer.userId);
  const now = new Date().toISOString();
  if (!prefs) {
    prefs = {
      user_id: viewer.userId,
      push_enabled: input.pushEnabled,
      email_enabled: input.emailEnabled,
      digest_frequency: input.digestFrequency,
      quiet_hours_start: null,
      quiet_hours_end: null,
      show_message_preview: input.showMessagePreview,
      updated_at: now,
    };
    db.notification_prefs.push(prefs);
  } else {
    prefs.push_enabled = input.pushEnabled;
    prefs.email_enabled = input.emailEnabled;
    prefs.digest_frequency = input.digestFrequency;
    prefs.show_message_preview = input.showMessagePreview;
    prefs.updated_at = now;
  }

  await persistLocalDb(db);
  return { ok: true };
}

export async function createBusinessOrganization(
  headers: Headers,
  input: {
    name: string;
    slug: string;
    brandColor: string;
    welcomeMessage: string;
  },
) {
  if (isUsingSupabaseBackend()) return pgCreateBusinessOrganization(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const cleanSlug = normalizeSlug(input.slug);
  if (!isValidHandle(cleanSlug)) {
    throw new Error(
      "Workspace slug must be 3–30 lowercase letters, numbers, or hyphens and not reserved.",
    );
  }

  const db = await readLocalDb();
  if (
    db.organizations.some((o) => o.slug === cleanSlug) ||
    db.profiles.some((p) => p.handle === cleanSlug)
  ) {
    throw new Error("That slug or handle is already in use.");
  }

  const now = new Date().toISOString();
  const orgId = crypto.randomUUID();
  const prof = db.profiles.find((p) => p.id === viewer.userId);
  if (isBillingEnforced() && prof?.plan !== "business") {
    throw new Error(
      "Business workspaces require an active Business plan. Upgrade in Settings first.",
    );
  }
  if (prof) prof.plan = "business";

  const org: OrganizationRecord = {
    id: orgId,
    name: input.name.trim().slice(0, 80) || "Organization",
    slug: cleanSlug,
    logo_url: null,
    brand_color: /^#[0-9a-fA-F]{6}$/.test(input.brandColor) ? input.brandColor : "#00C7B7",
    welcome_message:
      input.welcomeMessage.trim().slice(0, 320) ||
      "Share honest feedback with our team. Anonymous submissions never record personal identifiers.",
    plan: "business",
    retention_days: 365,
    created_by: viewer.userId,
    created_at: now,
  };
  db.organizations.push(org);
  db.memberships.push({
    id: crypto.randomUUID(),
    organization_id: orgId,
    user_id: viewer.userId,
    member_email: viewer.email,
    member_name: viewer.profile.display_name,
    role: "admin",
    created_at: now,
  });

  const starterCategories = [
    {
      name: "Service & Experience",
      color: "#00C7B7",
      keywords: ["service", "staff", "wait", "support"],
    },
    {
      name: "Facilities & Operations",
      color: "#74E3D5",
      keywords: ["room", "clean", "wifi", "power"],
    },
    {
      name: "Leadership & Policy",
      color: "#F59E0B",
      keywords: ["management", "policy", "fairness"],
    },
  ];
  for (const c of starterCategories) {
    db.categories.push({
      id: crypto.randomUUID(),
      organization_id: orgId,
      name: c.name,
      color: c.color,
      keywords: c.keywords,
      created_at: now,
    });
  }

  const defaultLinkId = crypto.randomUUID();
  db.links.push({
    id: defaultLinkId,
    owner_id: viewer.userId,
    organization_id: orgId,
    form_id: null,
    slug: "general-feedback",
    title: `${org.name} — General Feedback`,
    prompt: "Tell us what is working well and what we should improve.",
    type: "private_threads",
    allowed_identities: ["anonymous", "pseudonym", "named"],
    access: "open",
    feed_visibility: "owner_only",
    status: "active",
    keyword_filters: [],
    auto_pause_limit: 200,
    default_continuity: "continue",
    responder_voice: `${org.name} Team`,
    created_at: now,
  });

  db.audit_logs.unshift({
    id: crypto.randomUUID(),
    organization_id: orgId,
    actor_user_id: viewer.userId,
    actor_label: viewer.profile.display_name,
    action: "workspace.created",
    target_type: "organization",
    target_id: orgId,
    metadata: { name: org.name, slug: org.slug },
    created_at: now,
  });

  await persistLocalDb(db);
  return org;
}

export async function getOrganizationSuiteData(headers: Headers, orgSlug: string) {
  if (isUsingSupabaseBackend()) return pgGetOrganizationSuiteData(headers, orgSlug);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const org = db.organizations.find((o) => o.slug === normalizeSlug(orgSlug));
  if (!org) return null;

  const membership = db.memberships.find(
    (m) => m.organization_id === org.id && m.user_id === viewer.userId,
  );
  if (!membership) throw new Error("You are not a member of this organization workspace.");

  const orgLinks = db.links.filter((l) => l.organization_id === org.id);
  const linkIds = new Set(orgLinks.map((l) => l.id));
  const categories = db.categories.filter((c) => c.organization_id === org.id);
  const formTemplates = db.form_templates.filter((f) => f.organization_id === org.id);
  const escalationRules = db.escalation_rules.filter((r) => r.organization_id === org.id);
  const members = db.memberships
    .filter((m) => m.organization_id === org.id)
    .map((m) => {
      const prof = db.profiles.find((p) => p.id === m.user_id);
      const usr = db.users.find((u) => u.id === m.user_id);
      return {
        id: m.id,
        userId: m.user_id,
        name: prof?.display_name || m.member_name || "Team Member",
        email: usr?.email || m.member_email || "",
        role: m.role,
        createdAt: m.created_at,
      };
    });

  const threads = db.threads
    .filter((t) => linkIds.has(t.link_id))
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));

  const enrichedThreads = threads.map((t) => {
    const link = orgLinks.find((l) => l.id === t.link_id)!;
    const msgs = db.messages
      .filter((m) => m.thread_id === t.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const cat = t.category_id ? categories.find((c) => c.id === t.category_id) : undefined;
    const assignee = t.assigned_to ? members.find((m) => m.userId === t.assigned_to) : undefined;

    return {
      id: t.id,
      linkId: link.id,
      linkTitle: link.title,
      linkSlug: link.slug,
      type: t.type,
      publicLabel: t.public_label || "Anonymous",
      state: t.state,
      workflowStatus: t.workflow_status,
      categoryId: t.category_id,
      categoryName: cat?.name ?? null,
      categoryColor: cat?.color ?? null,
      assignedTo: t.assigned_to,
      assigneeName: assignee?.name ?? null,
      tags: t.tags,
      ownerUnread: t.owner_unread,
      lastMessageAt: t.last_message_at,
      createdAt: t.created_at,
      messages: msgs.map((m) => ({
        id: m.id,
        senderType: m.sender_type,
        senderLabel:
          m.sender_type === "respondent"
            ? t.public_label || "Anonymous"
            : m.responder_label || link.responder_voice,
        body: m.deleted_at ? "Message deleted by sender." : m.body,
        formResponse: m.form_response,
        state: m.state,
        createdAt: m.created_at,
      })),
    };
  });

  // Compute SQL-equivalent analytics aggregates (strictly zero personal identifiers)
  const totalThreads = enrichedThreads.length;
  const resolvedCount = enrichedThreads.filter((t) => t.workflowStatus === "resolved").length;
  const resolutionRate = totalThreads > 0 ? Math.round((resolvedCount / totalThreads) * 100) : 0;

  let responseMinutesSum = 0;
  let respondedThreadsCount = 0;
  const ratings: number[] = [];

  for (const t of enrichedThreads) {
    const firstResp = t.messages.find((m) => m.senderType === "respondent");
    const firstReply = t.messages.find((m) => m.senderType !== "respondent");
    if (firstResp && firstReply) {
      const diffMins = Math.max(
        1,
        Math.round(
          (new Date(firstReply.createdAt).getTime() - new Date(firstResp.createdAt).getTime()) /
            60000,
        ),
      );
      responseMinutesSum += diffMins;
      respondedThreadsCount += 1;
    }
    for (const m of t.messages) {
      if (m.formResponse) {
        for (const val of Object.values(m.formResponse)) {
          if (typeof val === "number" && val >= 1 && val <= 5) {
            ratings.push(val);
          }
        }
      }
    }
  }

  const avgResponseMinutes =
    respondedThreadsCount > 0 ? Math.round(responseMinutesSum / respondedThreadsCount) : 0;
  const avgRating =
    ratings.length > 0
      ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
      : null;

  const categoryBreakdown = categories.map((c) => ({
    name: c.name,
    color: c.color,
    count: enrichedThreads.filter((t) => t.categoryId === c.id).length,
  }));

  const volumeByLink = orgLinks.map((l) => ({
    name: l.title.slice(0, 24),
    slug: l.slug,
    threads: enrichedThreads.filter((t) => t.linkId === l.id).length,
  }));

  const auditLogs =
    membership.role === "admin"
      ? db.audit_logs.filter((a) => a.organization_id === org.id).slice(0, 50)
      : [];

  return {
    viewer,
    organization: org,
    memberRole: membership.role,
    links: orgLinks,
    categories,
    formTemplates,
    escalationRules,
    members,
    threads: enrichedThreads,
    analytics: {
      totalThreads,
      resolvedCount,
      resolutionRate,
      avgResponseMinutes,
      avgRating,
      ratingsCount: ratings.length,
      categoryBreakdown,
      volumeByLink,
    },
    auditLogs,
  };
}

export async function manageOrganizationConfig(
  headers: Headers,
  input:
    | {
        kind: "add_category";
        organizationId: string;
        name: string;
        color: string;
        keywordsRaw: string;
      }
    | {
        kind: "add_form";
        organizationId: string;
        name: string;
        description: string;
        fields: StructuredFormField[];
      }
    | {
        kind: "add_escalation";
        organizationId: string;
        name: string;
        keywordsRaw: string;
        emailsRaw: string;
      }
    | {
        kind: "add_member";
        organizationId: string;
        email: string;
        name: string;
        role: OrgRole;
      }
    | {
        kind: "export_csv";
        organizationId: string;
      },
) {
  if (isUsingSupabaseBackend()) return pgManageOrganizationConfig(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const db = await readLocalDb();
  const membership = db.memberships.find(
    (m) => m.organization_id === input.organizationId && m.user_id === viewer.userId,
  );
  if (!membership || membership.role !== "admin") {
    throw new Error("Organization admin role is required for this action.");
  }

  const now = new Date().toISOString();

  if (input.kind === "add_category") {
    const cat: CategoryRecord = {
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      name: input.name.trim().slice(0, 50),
      color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : "#00C7B7",
      keywords: parseKeywordInput(input.keywordsRaw),
      created_at: now,
    };
    db.categories.push(cat);
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "category.created",
      target_type: "category",
      target_id: cat.id,
      metadata: { name: cat.name },
      created_at: now,
    });
    await persistLocalDb(db);
    return { ok: true };
  }

  if (input.kind === "add_form") {
    const form: FormTemplateRecord = {
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      name: input.name.trim().slice(0, 60) || "Feedback Form",
      description: input.description.trim().slice(0, 200),
      fields: input.fields,
      created_at: now,
    };
    db.form_templates.push(form);
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "form_template.created",
      target_type: "form_template",
      target_id: form.id,
      metadata: { name: form.name, fieldCount: form.fields.length },
      created_at: now,
    });
    await persistLocalDb(db);
    return { ok: true };
  }

  if (input.kind === "add_escalation") {
    const emails = input.emailsRaw
      .split(/[,\n]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes("@"));
    const rule: EscalationRuleRecord = {
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      name: input.name.trim().slice(0, 60) || "Urgent Escalation",
      keywords: parseKeywordInput(input.keywordsRaw),
      notify_emails: emails,
      active: true,
      created_at: now,
    };
    db.escalation_rules.push(rule);
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "escalation_rule.created",
      target_type: "escalation_rule",
      target_id: rule.id,
      metadata: { name: rule.name },
      created_at: now,
    });
    await persistLocalDb(db);
    return { ok: true };
  }

  if (input.kind === "add_member") {
    const cleanEmail = input.email.trim().toLowerCase();
    let targetUser = db.users.find((u) => u.email === cleanEmail);
    if (!targetUser) {
      const uid = crypto.randomUUID();
      targetUser = {
        id: uid,
        email: cleanEmail,
        passwordHash: await sha256Hex(`pw:invited-${randomHex(8)}:${getSessionSecret()}`),
        createdAt: now,
      };
      db.users.push(targetUser);
      db.profiles.push({
        id: uid,
        handle: null,
        display_name: input.name.trim() || cleanEmail.split("@")[0] || "Member",
        bio: "",
        avatar_url: null,
        age_confirmed: true,
        plan: "business",
        theme_color: "#00C7B7",
        created_at: now,
      });
    }
    const existingMem = db.memberships.find(
      (m) => m.organization_id === input.organizationId && m.user_id === targetUser!.id,
    );
    if (existingMem) {
      existingMem.role = input.role;
    } else {
      db.memberships.push({
        id: crypto.randomUUID(),
        organization_id: input.organizationId,
        user_id: targetUser.id,
        member_email: cleanEmail,
        member_name: input.name.trim() || cleanEmail,
        role: input.role,
        created_at: now,
      });
    }
    db.audit_logs.unshift({
      id: crypto.randomUUID(),
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "member.upserted",
      target_type: "membership",
      target_id: cleanEmail,
      metadata: { role: input.role },
      created_at: now,
    });
    await persistLocalDb(db);
    return { ok: true };
  }

  // Export CSV — strictly excludes device_token_hash, secret_hash, recovery_code_hash, or any IP
  const orgLinks = db.links.filter((l) => l.organization_id === input.organizationId);
  const linkMap = new Map(orgLinks.map((l) => [l.id, l]));
  const catMap = new Map(
    db.categories
      .filter((c) => c.organization_id === input.organizationId)
      .map((c) => [c.id, c.name]),
  );

  const rows: string[] = [
    [
      "thread_id",
      "department_link",
      "sender_alias_or_name",
      "workflow_status",
      "category",
      "created_at",
      "message_body",
      "structured_answers",
    ].join(","),
  ];

  for (const t of db.threads.filter((th) => linkMap.has(th.link_id))) {
    const link = linkMap.get(t.link_id)!;
    const catName = t.category_id
      ? (catMap.get(t.category_id) ?? "Uncategorized")
      : "Uncategorized";
    for (const m of db.messages.filter((msg) => msg.thread_id === t.id && !msg.deleted_at)) {
      rows.push(
        [
          csvCell(t.id),
          csvCell(link.title),
          csvCell(m.sender_type === "respondent" ? t.public_label : (m.responder_label ?? "Team")),
          csvCell(t.workflow_status),
          csvCell(catName),
          csvCell(m.created_at),
          csvCell(m.body),
          csvCell(m.form_response ? JSON.stringify(m.form_response) : ""),
        ].join(","),
      );
    }
  }

  db.audit_logs.unshift({
    id: crypto.randomUUID(),
    organization_id: input.organizationId,
    actor_user_id: viewer.userId,
    actor_label: viewer.profile.display_name,
    action: "report.exported_csv",
    target_type: "organization",
    target_id: input.organizationId,
    metadata: { rowCount: rows.length - 1 },
    created_at: now,
  });
  await persistLocalDb(db);

  return { ok: true, csv: rows.join("\n") };
}

function csvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return `"${escaped}"`;
}

export async function getPlatformAdminQueue(headers: Headers) {
  if (isUsingSupabaseBackend()) return pgGetPlatformAdminQueue(headers);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  if (!viewer.roles.includes("admin") && !viewer.roles.includes("moderator")) {
    throw new Error("Platform moderator or admin privileges required.");
  }

  const db = await readLocalDb();
  const reports = db.reports.map((r) => {
    const msg = db.messages.find((m) => m.id === r.message_id);
    const thread = msg ? db.threads.find((t) => t.id === msg.thread_id) : undefined;
    const link = thread ? db.links.find((l) => l.id === thread.link_id) : undefined;
    return {
      ...r,
      linkId: link?.id ?? null,
      linkSlug: link?.slug ?? "unknown",
      linkTitle: link?.title ?? "Deleted link",
      linkStatus: link?.status ?? "paused",
    };
  });

  return {
    viewer,
    reports,
    stats: {
      totalMessages: db.messages.length,
      autoHeldMessages: db.messages.filter(
        (m) => m.state === "pending_review" || m.state === "hidden",
      ).length,
      openReports: db.reports.filter((r) => r.status === "open").length,
      blockedIdentities: db.respondent_identities.filter((i) => i.blocked).length,
    },
  };
}

export async function resolvePlatformReport(
  headers: Headers,
  input: {
    reportId: string;
    status: "resolved" | "dismissed";
    hideMessage?: boolean;
    pauseLink?: boolean;
  },
) {
  if (isUsingSupabaseBackend()) return pgResolvePlatformReport(headers, input);
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  if (!viewer.roles.includes("admin") && !viewer.roles.includes("moderator")) {
    throw new Error("Forbidden");
  }

  const db = await readLocalDb();
  const report = db.reports.find((r) => r.id === input.reportId);
  if (!report) throw new Error("Report not found.");

  report.status = input.status;
  const msg = db.messages.find((m) => m.id === report.message_id);
  if (msg && input.hideMessage) {
    msg.state = "hidden";
  }
  if (msg && input.pauseLink) {
    const thread = db.threads.find((t) => t.id === msg.thread_id);
    const link = thread ? db.links.find((l) => l.id === thread.link_id) : undefined;
    if (link) link.status = "paused";
  }

  await persistLocalDb(db);
  return { ok: true };
}

export async function generateQrCodeData(url: string, darkColor = "#071114") {
  const QRCode = await import("qrcode");
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 2,
    width: 320,
    color: {
      dark: darkColor,
      light: "#FFFFFF",
    },
  });
  const pngDataUrl = await QRCode.toDataURL(url, {
    margin: 2,
    width: 640,
    color: {
      dark: darkColor,
      light: "#FFFFFF",
    },
  });
  return { svg, pngDataUrl };
}

export function isBillingEnforced(): boolean {
  return process.env["NODE_ENV"] === "production";
}

export async function setUserPlanFromBilling(params: {
  userId: string;
  plan: string;
  provider: "paystack" | "stripe";
  providerRef: string;
  periodEnd: string | null;
}) {
  if (isUsingSupabaseBackend()) {
    await supabaseAdmin.from("profiles").update({ plan: params.plan }).eq("id", params.userId);
    await supabaseAdmin.from("subscriptions").insert({
      owner_user_id: params.userId,
      plan: params.plan,
      provider: params.provider,
      provider_ref: params.providerRef,
      status: params.plan === "free" ? "canceled" : "active",
      current_period_end: params.periodEnd,
    });
    return { ok: true, updated: true };
  }

  const db = await readLocalDb();
  const profile = db.profiles.find((p) => p.id === params.userId);
  if (profile) profile.plan = params.plan;
  await persistLocalDb(db);

  return { ok: true, updated: Boolean(profile) };
}

export async function savePushSubscription(
  headers: Headers,
  input: { endpoint: string; p256dh: string; auth: string; userAgent: string },
) {
  if (isUsingSupabaseBackend()) return pgSavePushSubscription(headers, input);
  const actor = await resolveActorFromHeaders(headers);
  if (!actor) throw new Error("Unauthorized");
  if (!input.endpoint.startsWith("https://")) throw new Error("Invalid push endpoint.");

  const db = await readLocalDb();
  const subscriptions = (db.push_subscriptions ??= []);
  const existing = subscriptions.find((s) => s.endpoint === input.endpoint);
  if (existing) {
    existing.user_id = actor.userId;
    existing.p256dh = input.p256dh;
    existing.auth = input.auth;
  } else {
    subscriptions.push({
      id: crypto.randomUUID(),
      user_id: actor.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      user_agent: input.userAgent.slice(0, 160),
      created_at: new Date().toISOString(),
    });
  }
  await persistLocalDb(db);
  return { ok: true };
}

export async function removePushSubscription(headers: Headers, endpoint: string) {
  if (isUsingSupabaseBackend()) return pgRemovePushSubscription(headers, endpoint);
  const actor = await resolveActorFromHeaders(headers);
  if (!actor) throw new Error("Unauthorized");
  const db = await readLocalDb();
  db.push_subscriptions = (db.push_subscriptions ?? []).filter(
    (s) => !(s.endpoint === endpoint && s.user_id === actor.userId),
  );
  await persistLocalDb(db);
  return { ok: true };
}

async function notifyOwnerPush(db: LocalDatabaseState, userId: string, linkTitle: string) {
  const prefs = db.notification_prefs.find((p) => p.user_id === userId);
  if (prefs && !prefs.push_enabled) return;

  const gone: string[] = [];
  for (const sub of (db.push_subscriptions ?? []).filter((s) => s.user_id === userId)) {
    const result = await sendWebPush(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      { title: "Tellio", body: `New message on "${linkTitle}"`, url: "/app/inbox" },
    );
    if (result === "gone") gone.push(sub.endpoint);
  }

  if (gone.length > 0) {
    db.push_subscriptions = (db.push_subscriptions ?? []).filter((s) => !gone.includes(s.endpoint));
    await persistLocalDb(db);
  }
}

export async function listLocalDirectoryForAdmin(): Promise<{
  accounts: AdminAccountSummary[];
  organizations: AdminOrganizationSummary[];
}> {
  const db = await readLocalDb();
  const accounts: AdminAccountSummary[] = db.profiles.map((p) => {
    const usr = db.users.find((u) => u.id === p.id);
    const userRoles = db.roles.filter((r) => r.user_id === p.id).map((r) => r.role);
    return {
      userId: p.id,
      email: usr?.email ?? "",
      handle: p.handle,
      displayName: p.display_name || "Owner",
      plan: p.plan || "free",
      roles: userRoles.length > 0 ? userRoles : ["user"],
      personalLinkCount: db.links.filter((l) => l.owner_id === p.id && !l.organization_id).length,
      organizationCount: db.memberships.filter((m) => m.user_id === p.id).length,
      subscriptionProvider: p.plan === "free" ? null : "pilot_grant",
      subscriptionStatus: p.plan === "free" ? null : "active",
      createdAt: p.created_at,
    };
  });

  const organizations: AdminOrganizationSummary[] = db.organizations.map((o) => {
    const oLinks = db.links.filter((l) => l.organization_id === o.id);
    const oLinkIds = new Set(oLinks.map((l) => l.id));
    const creatorProf = db.profiles.find((p) => p.id === o.created_by);
    const creatorUsr = db.users.find((u) => u.id === o.created_by);
    return {
      id: o.id,
      name: o.name,
      slug: o.slug,
      plan: o.plan,
      brandColor: o.brand_color,
      ownerName: creatorProf?.display_name ?? "Admin",
      ownerEmail: creatorUsr?.email ?? "",
      memberCount: db.memberships.filter((m) => m.organization_id === o.id).length,
      linkCount: oLinks.length,
      threadCount: db.threads.filter((t) => oLinkIds.has(t.link_id)).length,
      createdAt: o.created_at,
    };
  });

  return { accounts, organizations };
}

export async function adminApplyLocalAccountChange(input: {
  targetUserId: string;
  plan?: string | undefined;
  grantRole?: "admin" | "moderator" | null | undefined;
  revokeRole?: "admin" | "moderator" | null | undefined;
}) {
  const db = await readLocalDb();
  if (input.plan) {
    const prof = db.profiles.find((p) => p.id === input.targetUserId);
    if (prof) prof.plan = input.plan;
  }
  if (input.grantRole) {
    const exists = db.roles.some(
      (r) => r.user_id === input.targetUserId && r.role === input.grantRole,
    );
    if (!exists) {
      db.roles.push({ user_id: input.targetUserId, role: input.grantRole });
    }
  }
  if (input.revokeRole) {
    db.roles = db.roles.filter(
      (r) => !(r.user_id === input.targetUserId && r.role === input.revokeRole),
    );
  }
  await persistLocalDb(db);
}
