import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import { getPlanEntitlements } from "./tellio-cms.server";
import {
  TIER_CAPABILITIES,
  formatIdentityLabel,
  isValidHandle,
  isValidSlug,
  normalizeSlug,
  parseKeywordInput,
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
import {
  getViewerState,
  isBillingEnforced,
  type AuditLogRecord,
  type CategoryRecord,
  type EscalationRuleRecord,
  type FormTemplateRecord,
  type LinkRecord,
  type OrganizationRecord,
  type ReportRecord,
} from "./tellio-store.server";

function csvCell(val: string): string {
  return `"${val.replace(/"/g, '""')}"`;
}

async function pgCanAccessLink(
  link: { owner_id: string; organization_id: string | null },
  userId: string,
  allowedOrgRoles: OrgRole[] = ["admin", "responder"],
): Promise<boolean> {
  if (!link.organization_id) return link.owner_id === userId;
  const { data: mem } = await supabaseAdmin
    .from("memberships")
    .select("role")
    .eq("organization_id", link.organization_id)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(mem && allowedOrgRoles.includes(mem.role as OrgRole));
}

export async function pgGetOwnerDashboardData(headers: Headers) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const { data: linksRaw } = await supabaseAdmin
    .from("links")
    .select("*")
    .eq("owner_id", viewer.userId)
    .is("organization_id", null)
    .order("created_at", { ascending: false });

  const personalLinks = (linksRaw ?? []) as LinkRecord[];
  const linkIds = personalLinks.map((l) => l.id);

  const { data: threadsRaw } =
    linkIds.length > 0
      ? await supabaseAdmin
          .from("threads")
          .select("*")
          .in("link_id", linkIds)
          .order("pinned", { ascending: false })
          .order("last_message_at", { ascending: false })
      : { data: [] };

  const threadIds = (threadsRaw ?? []).map((t) => t.id);
  const [{ data: msgsRaw }, { data: identsRaw }] =
    linkIds.length > 0
      ? await Promise.all([
          threadIds.length > 0
            ? supabaseAdmin
                .from("messages")
                .select("*")
                .in("thread_id", threadIds)
                .order("created_at", { ascending: true })
            : Promise.resolve({ data: [] }),
          supabaseAdmin
            .from("respondent_identities")
            .select("id, link_id, alias, display_name, identity_mode, blocked")
            .in("link_id", linkIds),
        ])
      : [{ data: [] }, { data: [] }];

  const identMap = new Map((identsRaw ?? []).map((i) => [i.id, i]));
  const linkMap = new Map(personalLinks.map((l) => [l.id, l]));

  const enrichedThreads = (threadsRaw ?? []).map((t) => {
    const link = linkMap.get(t.link_id)!;
    const threadMessages = (msgsRaw ?? []).filter((m) => m.thread_id === t.id);
    const lastMsg = threadMessages.at(-1);
    const identity = t.respondent_identity_id ? identMap.get(t.respondent_identity_id) : undefined;

    return {
      id: t.id,
      linkId: t.link_id,
      linkTitle: link.title,
      linkSlug: link.slug,
      type: t.type as "private" | "feed",
      publicLabel: t.public_label || identity?.alias || "Anonymous",
      ownerLabel: t.owner_label,
      identityMode: (identity?.identity_mode as IdentityMode) ?? "anonymous",
      senderBlocked: Boolean(identity?.blocked),
      state: t.state as "pending" | "open" | "closed" | "blocked",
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
        const msgIdent = m.identity_id ? identMap.get(m.identity_id) : undefined;
        return {
          id: m.id,
          senderType: m.sender_type as "respondent" | "owner" | "member",
          senderLabel:
            m.sender_type === "respondent"
              ? msgIdent
                ? formatIdentityLabel(
                    msgIdent.identity_mode as IdentityMode,
                    msgIdent.alias,
                    msgIdent.display_name,
                  )
                : t.public_label || "Anonymous"
              : m.responder_label || viewer.profile.display_name,
          body: m.deleted_at ? "Message deleted by sender." : m.body,
          deleted: Boolean(m.deleted_at),
          replyToId: m.reply_to_id,
          state: m.state as "visible" | "pending_review" | "hidden" | "published",
          pinned: m.pinned,
          answered: m.answered,
          moderationScore: Number(m.moderation_score),
          formResponse: (m.form_response as StructuredFormAnswers | null) ?? null,
          createdAt: m.created_at,
        };
      }),
    };
  });

  const linksSummary = personalLinks.map((l) => {
    const lThreads = enrichedThreads.filter((t) => t.linkId === l.id);
    return {
      ...l,
      threadCount: lThreads.length,
      totalMessages: lThreads.reduce((acc, t) => acc + t.messageCount, 0),
      unreadCount: lThreads.reduce((acc, t) => acc + t.ownerUnread, 0),
    };
  });

  return {
    viewer,
    links: linksSummary,
    threads: enrichedThreads,
    totalUnread: enrichedThreads.reduce((sum, t) => sum + t.ownerUnread, 0),
  };
}

export async function pgSaveOwnerLink(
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
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const slug = normalizeSlug(input.slug);
  if (!isValidSlug(slug)) {
    throw new Error("Slug must be 2–40 lowercase letters, numbers, or hyphens.");
  }

  let effectivePlan = viewer.profile.plan || "free";
  if (input.organizationId) {
    const ok = await pgCanAccessLink(
      { owner_id: viewer.userId, organization_id: input.organizationId },
      viewer.userId,
      ["admin"],
    );
    if (!ok) throw new Error("Only organization admins can create or edit workspace links.");
    effectivePlan = "business";
  }

  const caps = await getPlanEntitlements(effectivePlan);
  if (!input.linkId && !input.organizationId) {
    const { count } = await supabaseAdmin
      .from("links")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", viewer.userId)
      .is("organization_id", null);
    if ((count ?? 0) >= caps.maxPersonalLinks) {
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
    const { data: existing } = await supabaseAdmin
      .from("links")
      .select("*")
      .eq("id", input.linkId)
      .maybeSingle();
    if (!existing) throw new Error("Link not found.");
    if (!(await pgCanAccessLink(existing, viewer.userId, ["admin"]))) throw new Error("Forbidden");

    const { data: updated, error } = await supabaseAdmin
      .from("links")
      .update({
        slug,
        title: input.title.trim() || "Send me a message",
        prompt: input.prompt.trim(),
        type: input.type,
        allowed_identities: allowed,
        access,
        feed_visibility: feedVisibility,
        keyword_filters: keywords,
        auto_pause_limit: Math.max(5, Math.min(10000, input.autoPauseLimit || 60)),
        default_continuity: input.defaultContinuity,
        form_id: input.formId ?? null,
        ...(input.responderVoice ? { responder_voice: input.responderVoice.trim() } : {}),
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error || !updated) throw new Error(error?.message ?? "Could not update link.");
    if (input.organizationId) {
      await supabaseAdmin.from("audit_logs").insert({
        organization_id: input.organizationId,
        actor_user_id: viewer.userId,
        actor_label: viewer.profile.display_name,
        action: "link.updated",
        target_type: "link",
        target_id: updated.id,
        metadata: { slug: updated.slug },
      });
    }
    return updated as LinkRecord;
  }

  const { data: created, error } = await supabaseAdmin
    .from("links")
    .insert({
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
    })
    .select("*")
    .single();

  if (error || !created) throw new Error(error?.message ?? "A link with that slug already exists.");

  if (created.type === "group_feed") {
    await supabaseAdmin.from("threads").insert({
      link_id: created.id,
      type: "feed",
      public_label: created.title,
      state: "open",
    });
  }

  if (input.organizationId) {
    await supabaseAdmin.from("audit_logs").insert({
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "link.created",
      target_type: "link",
      target_id: created.id,
      metadata: { slug: created.slug, type: created.type },
    });
  }

  return created as LinkRecord;
}

export async function pgSetLinkStatus(
  headers: Headers,
  linkId: string,
  status: "active" | "paused",
) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  const { data: link } = await supabaseAdmin
    .from("links")
    .select("id, owner_id, organization_id")
    .eq("id", linkId)
    .maybeSingle();
  if (!link) throw new Error("Link not found.");
  if (!(await pgCanAccessLink(link, viewer.userId, ["admin"]))) throw new Error("Forbidden");

  await supabaseAdmin.from("links").update({ status }).eq("id", linkId);
  return { ok: true, status };
}

export async function pgMarkThreadRead(headers: Headers, threadId: string) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  const { data: thread } = await supabaseAdmin
    .from("threads")
    .select("id, link_id, owner_unread")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread) return { ok: false };
  const { data: link } = await supabaseAdmin
    .from("links")
    .select("owner_id, organization_id")
    .eq("id", thread.link_id)
    .maybeSingle();
  if (!link || !(await pgCanAccessLink(link, viewer.userId, ["admin", "responder", "viewer"]))) {
    throw new Error("Forbidden");
  }
  if (thread.owner_unread > 0) {
    await supabaseAdmin.from("threads").update({ owner_unread: 0 }).eq("id", threadId);
  }
  return { ok: true };
}

export async function pgPostOwnerOrMemberReply(
  headers: Headers,
  input: {
    threadId: string;
    body: string;
    replyToId?: string | null;
    publishInFeed?: boolean;
    responderVoiceOverride?: string;
  },
) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const cleanBody = input.body.trim();
  if (cleanBody.length < 1 || cleanBody.length > 2000) {
    throw new Error("Reply must be between 1 and 2,000 characters.");
  }

  const { data: thread } = await supabaseAdmin
    .from("threads")
    .select("*")
    .eq("id", input.threadId)
    .maybeSingle();
  if (!thread) throw new Error("Thread not found.");

  const { data: link } = await supabaseAdmin
    .from("links")
    .select("*")
    .eq("id", thread.link_id)
    .maybeSingle();
  if (!link || !(await pgCanAccessLink(link, viewer.userId, ["admin", "responder"]))) {
    throw new Error("You do not have responder access to this thread.");
  }

  const isOrg = Boolean(link.organization_id);
  const responderLabel =
    input.responderVoiceOverride?.trim() ||
    (isOrg ? link.responder_voice : viewer.profile.display_name);
  const shouldPublish = Boolean(input.publishInFeed && thread.type === "feed");

  if (input.replyToId) {
    await supabaseAdmin
      .from("messages")
      .update({ answered: true, ...(shouldPublish ? { state: "published" } : {}) })
      .eq("id", input.replyToId)
      .eq("thread_id", thread.id);
  }

  const { data: msg, error } = await supabaseAdmin
    .from("messages")
    .insert({
      thread_id: thread.id,
      sender_type: isOrg ? "member" : "owner",
      responder_label: responderLabel,
      body: cleanBody,
      reply_to_id: input.replyToId ?? null,
      state: shouldPublish ? "published" : "visible",
    })
    .select("*")
    .single();
  if (error || !msg) throw new Error(error?.message ?? "Failed to post reply.");

  await supabaseAdmin
    .from("threads")
    .update({
      owner_unread: 0,
      ...(thread.state === "pending" ? { state: "open" } : {}),
      ...(thread.workflow_status === "new" ? { workflow_status: "in_progress" } : {}),
    })
    .eq("id", thread.id);

  if (link.organization_id) {
    await supabaseAdmin.from("audit_logs").insert({
      organization_id: link.organization_id,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "thread.replied",
      target_type: "thread",
      target_id: thread.id,
      metadata: { responderVoice: responderLabel },
    });
  }

  return msg;
}

export async function pgUpdateThreadControls(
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
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const { data: thread } = await supabaseAdmin
    .from("threads")
    .select("*")
    .eq("id", input.threadId)
    .maybeSingle();
  if (!thread) throw new Error("Thread not found.");

  const { data: link } = await supabaseAdmin
    .from("links")
    .select("owner_id, organization_id")
    .eq("id", thread.link_id)
    .maybeSingle();
  if (!link || !(await pgCanAccessLink(link, viewer.userId, ["admin", "responder"]))) {
    throw new Error("Forbidden");
  }

  const patch: Database["public"]["Tables"]["threads"]["Update"] = {};
  switch (input.action) {
    case "accept":
    case "reopen":
      patch.state = "open";
      break;
    case "decline":
    case "close":
      patch.state = "closed";
      break;
    case "pin":
      patch.pinned = true;
      break;
    case "unpin":
      patch.pinned = false;
      break;
    case "rename":
      patch.owner_label = input.ownerLabel?.trim() ? input.ownerLabel.trim().slice(0, 80) : null;
      break;
    case "block_sender":
      patch.state = "blocked";
      if (thread.respondent_identity_id) {
        await supabaseAdmin
          .from("respondent_identities")
          .update({ blocked: true })
          .eq("id", thread.respondent_identity_id);
      }
      break;
    case "unblock_sender":
      patch.state = "open";
      if (thread.respondent_identity_id) {
        await supabaseAdmin
          .from("respondent_identities")
          .update({ blocked: false })
          .eq("id", thread.respondent_identity_id);
      }
      break;
    case "triage":
      if (input.workflowStatus) patch.workflow_status = input.workflowStatus;
      if (input.categoryId !== undefined) patch.category_id = input.categoryId || null;
      if (input.assignedTo !== undefined) patch.assigned_to = input.assignedTo || null;
      if (input.tagsRaw !== undefined) {
        patch.tags = parseKeywordInput(input.tagsRaw).slice(0, 10);
      }
      break;
  }

  if (Object.keys(patch).length > 0) {
    await supabaseAdmin.from("threads").update(patch).eq("id", thread.id);
  }

  if (link.organization_id) {
    await supabaseAdmin.from("audit_logs").insert({
      organization_id: link.organization_id,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: `thread.${input.action}`,
      target_type: "thread",
      target_id: thread.id,
      metadata: patch as unknown as Json,
    });
  }

  return { ok: true };
}

export async function pgUpdateMessageControls(
  headers: Headers,
  input: {
    messageId: string;
    action: "approve" | "hide" | "publish" | "unpublish" | "pin" | "unpin" | "toggle_answered";
  },
) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const { data: msg } = await supabaseAdmin
    .from("messages")
    .select("*")
    .eq("id", input.messageId)
    .maybeSingle();
  if (!msg) throw new Error("Message not found.");

  const { data: thread } = await supabaseAdmin
    .from("threads")
    .select("link_id")
    .eq("id", msg.thread_id)
    .maybeSingle();
  const { data: link } = thread
    ? await supabaseAdmin
        .from("links")
        .select("owner_id, organization_id")
        .eq("id", thread.link_id)
        .maybeSingle()
    : { data: null };

  if (!link || !(await pgCanAccessLink(link, viewer.userId, ["admin", "responder"]))) {
    throw new Error("Forbidden");
  }

  const patch: Database["public"]["Tables"]["messages"]["Update"] = {};
  if (input.action === "approve" || input.action === "unpublish") patch.state = "visible";
  if (input.action === "hide") patch.state = "hidden";
  if (input.action === "publish") patch.state = "published";
  if (input.action === "pin") patch.pinned = true;
  if (input.action === "unpin") patch.pinned = false;
  if (input.action === "toggle_answered") patch.answered = !msg.answered;

  await supabaseAdmin.from("messages").update(patch).eq("id", msg.id);
  return { ok: true };
}

export async function pgSubmitAbuseReport(
  headers: Headers,
  input: { messageId: string; reason: string },
) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 3) throw new Error("Please select or describe a reason for reporting.");

  const { data: msg } = await supabaseAdmin
    .from("messages")
    .select("id, body")
    .eq("id", input.messageId)
    .maybeSingle();
  if (!msg) throw new Error("Message not found.");

  await supabaseAdmin.from("reports").insert({
    message_id: msg.id,
    reporter_id: viewer.userId,
    reason: cleanReason.slice(0, 400),
    message_snapshot: msg.body,
    status: "open",
  });
  return { ok: true };
}

export async function pgUpdateOwnerSettings(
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
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  await supabaseAdmin
    .from("profiles")
    .update({
      display_name: input.displayName.trim().slice(0, 80) || viewer.profile.display_name,
      bio: input.bio.trim().slice(0, 280),
      theme_color: /^#[0-9a-fA-F]{6}$/.test(input.themeColor) ? input.themeColor : "#00C7B7",
      ...(!isBillingEnforced() ? { plan: input.plan } : {}),
    })
    .eq("id", viewer.userId);

  await supabaseAdmin.from("notification_prefs").upsert({
    user_id: viewer.userId,
    push_enabled: input.pushEnabled,
    email_enabled: input.emailEnabled,
    digest_frequency: input.digestFrequency,
    show_message_preview: input.showMessagePreview,
    updated_at: new Date().toISOString(),
  });

  return { ok: true };
}

export async function pgCreateBusinessOrganization(
  headers: Headers,
  input: {
    name: string;
    slug: string;
    brandColor: string;
    welcomeMessage: string;
  },
) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  if (isBillingEnforced() && viewer.profile.plan !== "business") {
    throw new Error(
      "Business workspaces require an active Business plan. Upgrade in Settings first.",
    );
  }

  const cleanSlug = normalizeSlug(input.slug);
  if (!isValidHandle(cleanSlug)) {
    throw new Error(
      "Workspace slug must be 3–30 lowercase letters, numbers, or hyphens and not reserved.",
    );
  }

  const [{ data: existingOrg }, { data: existingProf }] = await Promise.all([
    supabaseAdmin.from("organizations").select("id").eq("slug", cleanSlug).maybeSingle(),
    supabaseAdmin.from("profiles").select("id").eq("handle", cleanSlug).maybeSingle(),
  ]);
  if (existingOrg || existingProf) throw new Error("That slug or handle is already in use.");

  if (!isBillingEnforced()) {
    await supabaseAdmin.from("profiles").update({ plan: "business" }).eq("id", viewer.userId);
  }

  const { data: org, error } = await supabaseAdmin
    .from("organizations")
    .insert({
      name: input.name.trim().slice(0, 80) || "Organization",
      slug: cleanSlug,
      brand_color: /^#[0-9a-fA-F]{6}$/.test(input.brandColor) ? input.brandColor : "#00C7B7",
      welcome_message:
        input.welcomeMessage.trim().slice(0, 320) ||
        "Share honest feedback with our team. Anonymous submissions never record personal identifiers.",
      created_by: viewer.userId,
    })
    .select("*")
    .single();
  if (error || !org) throw new Error(error?.message ?? "Failed to create workspace.");

  await supabaseAdmin.from("memberships").insert({
    organization_id: org.id,
    user_id: viewer.userId,
    role: "admin",
  });

  await supabaseAdmin.from("categories").insert([
    {
      organization_id: org.id,
      name: "Service & Experience",
      color: "#00C7B7",
      keywords: ["service", "staff", "wait", "support"],
    },
    {
      organization_id: org.id,
      name: "Facilities & Operations",
      color: "#74E3D5",
      keywords: ["room", "clean", "wifi", "power"],
    },
    {
      organization_id: org.id,
      name: "Leadership & Policy",
      color: "#F59E0B",
      keywords: ["management", "policy", "fairness"],
    },
  ]);

  await supabaseAdmin.from("links").insert({
    owner_id: viewer.userId,
    organization_id: org.id,
    slug: "general-feedback",
    title: `${org.name} — General Feedback`,
    prompt: "Tell us what is working well and what we should improve.",
    type: "private_threads",
    allowed_identities: ["anonymous", "pseudonym", "named"],
    access: "open",
    feed_visibility: "owner_only",
    status: "active",
    auto_pause_limit: 200,
    responder_voice: `${org.name} Team`,
  });

  await supabaseAdmin.from("audit_logs").insert({
    organization_id: org.id,
    actor_user_id: viewer.userId,
    actor_label: viewer.profile.display_name,
    action: "workspace.created",
    target_type: "organization",
    target_id: org.id,
    metadata: { name: org.name, slug: org.slug },
  });

  return org as OrganizationRecord;
}

export async function pgGetOrganizationSuiteData(headers: Headers, orgSlug: string) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const { data: org } = await supabaseAdmin
    .from("organizations")
    .select("*")
    .eq("slug", normalizeSlug(orgSlug))
    .maybeSingle();
  if (!org) return null;

  const { data: membership } = await supabaseAdmin
    .from("memberships")
    .select("*")
    .eq("organization_id", org.id)
    .eq("user_id", viewer.userId)
    .maybeSingle();
  if (!membership) throw new Error("You are not a member of this organization workspace.");

  const [
    { data: linksRaw },
    { data: categoriesRaw },
    { data: formsRaw },
    { data: rulesRaw },
    { data: memsRaw },
  ] = await Promise.all([
    supabaseAdmin.from("links").select("*").eq("organization_id", org.id),
    supabaseAdmin.from("categories").select("*").eq("organization_id", org.id),
    supabaseAdmin.from("form_templates").select("*").eq("organization_id", org.id),
    supabaseAdmin.from("escalation_rules").select("*").eq("organization_id", org.id),
    supabaseAdmin.from("memberships").select("*").eq("organization_id", org.id),
  ]);

  const orgLinks = (linksRaw ?? []) as LinkRecord[];
  const categories = (categoriesRaw ?? []) as CategoryRecord[];
  const formTemplates = ((formsRaw ?? []) as unknown as FormTemplateRecord[]).map((f) => ({
    ...f,
    fields: Array.isArray(f.fields) ? f.fields : [],
  }));
  const escalationRules = (rulesRaw ?? []) as EscalationRuleRecord[];

  const memberUserIds = (memsRaw ?? []).map((m) => m.user_id);
  const { data: memProfiles } =
    memberUserIds.length > 0
      ? await supabaseAdmin.from("profiles").select("id, display_name").in("id", memberUserIds)
      : { data: [] };
  const profMap = new Map((memProfiles ?? []).map((p) => [p.id, p]));

  const members = (memsRaw ?? []).map((m) => ({
    id: m.id,
    userId: m.user_id,
    name: profMap.get(m.user_id)?.display_name || "Team Member",
    email: "",
    role: m.role as OrgRole,
    createdAt: m.created_at,
  }));

  const linkIds = orgLinks.map((l) => l.id);
  const { data: threadsRaw } =
    linkIds.length > 0
      ? await supabaseAdmin
          .from("threads")
          .select("*")
          .in("link_id", linkIds)
          .order("last_message_at", { ascending: false })
      : { data: [] };

  const threadIds = (threadsRaw ?? []).map((t) => t.id);
  const { data: msgsRaw } =
    threadIds.length > 0
      ? await supabaseAdmin
          .from("messages")
          .select("*")
          .in("thread_id", threadIds)
          .order("created_at", { ascending: true })
      : { data: [] };

  const enrichedThreads = (threadsRaw ?? []).map((t) => {
    const link = orgLinks.find((l) => l.id === t.link_id)!;
    const msgs = (msgsRaw ?? []).filter((m) => m.thread_id === t.id);
    const cat = t.category_id ? categories.find((c) => c.id === t.category_id) : undefined;
    const assignee = t.assigned_to ? members.find((m) => m.userId === t.assigned_to) : undefined;

    return {
      id: t.id,
      linkId: link.id,
      linkTitle: link.title,
      linkSlug: link.slug,
      type: t.type as "private" | "feed",
      publicLabel: t.public_label || "Anonymous",
      state: t.state as "pending" | "open" | "closed" | "blocked",
      workflowStatus: t.workflow_status as WorkflowStatus,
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
        senderType: m.sender_type as "respondent" | "owner" | "member",
        senderLabel:
          m.sender_type === "respondent"
            ? t.public_label || "Anonymous"
            : m.responder_label || link.responder_voice,
        body: m.deleted_at ? "Message deleted by sender." : m.body,
        formResponse: (m.form_response as StructuredFormAnswers | null) ?? null,
        state: m.state as "visible" | "pending_review" | "hidden" | "published",
        createdAt: m.created_at,
      })),
    };
  });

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
      responseMinutesSum += Math.max(
        1,
        Math.round(
          (new Date(firstReply.createdAt).getTime() - new Date(firstResp.createdAt).getTime()) /
            60000,
        ),
      );
      respondedThreadsCount += 1;
    }
    for (const m of t.messages) {
      if (m.formResponse) {
        for (const val of Object.values(m.formResponse)) {
          if (typeof val === "number" && val >= 1 && val <= 5) ratings.push(val);
        }
      }
    }
  }

  const { data: logsRaw } =
    membership.role === "admin"
      ? await supabaseAdmin
          .from("audit_logs")
          .select("*")
          .eq("organization_id", org.id)
          .order("created_at", { ascending: false })
          .limit(50)
      : { data: [] };

  return {
    viewer,
    organization: org as OrganizationRecord,
    memberRole: membership.role as OrgRole,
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
      avgResponseMinutes:
        respondedThreadsCount > 0 ? Math.round(responseMinutesSum / respondedThreadsCount) : 0,
      avgRating:
        ratings.length > 0
          ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
          : null,
      ratingsCount: ratings.length,
      categoryBreakdown: categories.map((c) => ({
        name: c.name,
        color: c.color,
        count: enrichedThreads.filter((t) => t.categoryId === c.id).length,
      })),
      volumeByLink: orgLinks.map((l) => ({
        name: l.title.slice(0, 24),
        slug: l.slug,
        threads: enrichedThreads.filter((t) => t.linkId === l.id).length,
      })),
    },
    auditLogs: (logsRaw ?? []) as unknown as AuditLogRecord[],
  };
}

export async function pgManageOrganizationConfig(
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
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");

  const ok = await pgCanAccessLink(
    { owner_id: viewer.userId, organization_id: input.organizationId },
    viewer.userId,
    ["admin"],
  );
  if (!ok) throw new Error("Organization admin role is required for this action.");

  if (input.kind === "add_category") {
    const { data: cat, error } = await supabaseAdmin
      .from("categories")
      .insert({
        organization_id: input.organizationId,
        name: input.name.trim().slice(0, 50),
        color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : "#00C7B7",
        keywords: parseKeywordInput(input.keywordsRaw),
      })
      .select("id, name")
      .single();
    if (error || !cat) throw new Error(error?.message ?? "Could not create category.");
    await supabaseAdmin.from("audit_logs").insert({
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "category.created",
      target_type: "category",
      target_id: cat.id,
      metadata: { name: cat.name },
    });
    return { ok: true };
  }

  if (input.kind === "add_form") {
    const { data: form, error } = await supabaseAdmin
      .from("form_templates")
      .insert({
        organization_id: input.organizationId,
        name: input.name.trim().slice(0, 60) || "Feedback Form",
        description: input.description.trim().slice(0, 200),
        fields: input.fields as unknown as Json,
      })
      .select("id, name")
      .single();
    if (error || !form) throw new Error(error?.message ?? "Could not create form template.");
    await supabaseAdmin.from("audit_logs").insert({
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "form_template.created",
      target_type: "form_template",
      target_id: form.id,
      metadata: { name: form.name, fieldCount: input.fields.length },
    });
    return { ok: true };
  }

  if (input.kind === "add_escalation") {
    const emails = input.emailsRaw
      .split(/[,\n]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes("@"));
    const { data: rule, error } = await supabaseAdmin
      .from("escalation_rules")
      .insert({
        organization_id: input.organizationId,
        name: input.name.trim().slice(0, 60) || "Urgent Escalation",
        keywords: parseKeywordInput(input.keywordsRaw),
        notify_emails: emails,
        active: true,
      })
      .select("id, name")
      .single();
    if (error || !rule) throw new Error(error?.message ?? "Could not create escalation rule.");
    await supabaseAdmin.from("audit_logs").insert({
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "escalation_rule.created",
      target_type: "escalation_rule",
      target_id: rule.id,
      metadata: { name: rule.name },
    });
    return { ok: true };
  }

  if (input.kind === "add_member") {
    const cleanEmail = input.email.trim().toLowerCase();
    const { data: invited, error: invErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      cleanEmail,
      { data: { full_name: input.name.trim() || cleanEmail } },
    );
    let targetUserId = invited?.user?.id;
    if (!targetUserId) {
      const { data: listed } = await supabaseAdmin.auth.admin.listUsers();
      targetUserId = listed?.users.find((u) => u.email?.toLowerCase() === cleanEmail)?.id;
    }
    if (!targetUserId) {
      throw new Error(invErr?.message ?? "Could not invite or locate user account.");
    }

    await supabaseAdmin
      .from("memberships")
      .upsert(
        { organization_id: input.organizationId, user_id: targetUserId, role: input.role },
        { onConflict: "organization_id,user_id" },
      );

    await supabaseAdmin.from("audit_logs").insert({
      organization_id: input.organizationId,
      actor_user_id: viewer.userId,
      actor_label: viewer.profile.display_name,
      action: "member.upserted",
      target_type: "membership",
      target_id: cleanEmail,
      metadata: { role: input.role },
    });
    return { ok: true };
  }

  const [{ data: orgLinks }, { data: cats }] = await Promise.all([
    supabaseAdmin.from("links").select("id, title").eq("organization_id", input.organizationId),
    supabaseAdmin.from("categories").select("id, name").eq("organization_id", input.organizationId),
  ]);
  const linkMap = new Map((orgLinks ?? []).map((l) => [l.id, l.title]));
  const catMap = new Map((cats ?? []).map((c) => [c.id, c.name]));
  const linkIds = Array.from(linkMap.keys());

  const { data: threads } =
    linkIds.length > 0
      ? await supabaseAdmin
          .from("threads")
          .select("id, link_id, public_label, workflow_status, category_id")
          .in("link_id", linkIds)
      : { data: [] };
  const threadIds = (threads ?? []).map((t) => t.id);
  const { data: msgs } =
    threadIds.length > 0
      ? await supabaseAdmin
          .from("messages")
          .select("thread_id, sender_type, responder_label, body, form_response, created_at")
          .in("thread_id", threadIds)
          .is("deleted_at", null)
          .order("created_at", { ascending: true })
      : { data: [] };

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

  for (const t of threads ?? []) {
    const linkTitle = linkMap.get(t.link_id) ?? "Link";
    const catName = t.category_id
      ? (catMap.get(t.category_id) ?? "Uncategorized")
      : "Uncategorized";
    for (const m of (msgs ?? []).filter((msg) => msg.thread_id === t.id)) {
      rows.push(
        [
          csvCell(t.id),
          csvCell(linkTitle),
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

  await supabaseAdmin.from("audit_logs").insert({
    organization_id: input.organizationId,
    actor_user_id: viewer.userId,
    actor_label: viewer.profile.display_name,
    action: "report.exported_csv",
    target_type: "organization",
    target_id: input.organizationId,
    metadata: { rowCount: rows.length - 1 },
  });

  return { ok: true, csv: rows.join("\n") };
}

export async function pgGetPlatformAdminQueue(headers: Headers) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  if (!viewer.roles.includes("admin") && !viewer.roles.includes("moderator")) {
    throw new Error("Platform moderator or admin privileges required.");
  }

  const [
    { data: reportsRaw },
    { count: totalMessages },
    { count: autoHeldMessages },
    { count: openReports },
    { count: blockedIdentities },
  ] = await Promise.all([
    supabaseAdmin.from("reports").select("*").order("created_at", { ascending: false }).limit(100),
    supabaseAdmin.from("messages").select("id", { count: "exact", head: true }),
    supabaseAdmin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .in("state", ["pending_review", "hidden"]),
    supabaseAdmin.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabaseAdmin
      .from("respondent_identities")
      .select("id", { count: "exact", head: true })
      .eq("blocked", true),
  ]);

  const msgIds = (reportsRaw ?? []).map((r) => r.message_id);
  const { data: msgs } =
    msgIds.length > 0
      ? await supabaseAdmin.from("messages").select("id, thread_id").in("id", msgIds)
      : { data: [] };
  const threadIds = (msgs ?? []).map((m) => m.thread_id);
  const { data: threads } =
    threadIds.length > 0
      ? await supabaseAdmin.from("threads").select("id, link_id").in("id", threadIds)
      : { data: [] };
  const linkIds = (threads ?? []).map((t) => t.link_id);
  const { data: links } =
    linkIds.length > 0
      ? await supabaseAdmin.from("links").select("id, slug, title, status").in("id", linkIds)
      : { data: [] };

  const msgMap = new Map((msgs ?? []).map((m) => [m.id, m]));
  const threadMap = new Map((threads ?? []).map((t) => [t.id, t]));
  const linkMap = new Map((links ?? []).map((l) => [l.id, l]));

  return {
    viewer,
    reports: ((reportsRaw ?? []) as ReportRecord[]).map((r) => {
      const msg = msgMap.get(r.message_id);
      const thread = msg ? threadMap.get(msg.thread_id) : undefined;
      const link = thread ? linkMap.get(thread.link_id) : undefined;
      return {
        ...r,
        linkId: link?.id ?? null,
        linkSlug: link?.slug ?? "unknown",
        linkTitle: link?.title ?? "Deleted link",
        linkStatus: (link?.status as "active" | "paused") ?? "paused",
      };
    }),
    stats: {
      totalMessages: totalMessages ?? 0,
      autoHeldMessages: autoHeldMessages ?? 0,
      openReports: openReports ?? 0,
      blockedIdentities: blockedIdentities ?? 0,
    },
  };
}

export async function pgResolvePlatformReport(
  headers: Headers,
  input: {
    reportId: string;
    status: "resolved" | "dismissed";
    hideMessage?: boolean;
    pauseLink?: boolean;
  },
) {
  const viewer = await getViewerState(headers);
  if (!viewer) throw new Error("Unauthorized");
  if (!viewer.roles.includes("admin") && !viewer.roles.includes("moderator")) {
    throw new Error("Forbidden");
  }

  const { data: report } = await supabaseAdmin
    .from("reports")
    .select("*")
    .eq("id", input.reportId)
    .maybeSingle();
  if (!report) throw new Error("Report not found.");

  await supabaseAdmin.from("reports").update({ status: input.status }).eq("id", report.id);

  if (input.hideMessage || input.pauseLink) {
    const { data: msg } = await supabaseAdmin
      .from("messages")
      .select("id, thread_id")
      .eq("id", report.message_id)
      .maybeSingle();
    if (msg && input.hideMessage) {
      await supabaseAdmin.from("messages").update({ state: "hidden" }).eq("id", msg.id);
    }
    if (msg && input.pauseLink) {
      const { data: thread } = await supabaseAdmin
        .from("threads")
        .select("link_id")
        .eq("id", msg.thread_id)
        .maybeSingle();
      if (thread) {
        await supabaseAdmin.from("links").update({ status: "paused" }).eq("id", thread.link_id);
      }
    }
  }

  return { ok: true };
}
