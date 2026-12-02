import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { getPublicPlatformCatalog } from "./tellio-cms.server";
import {
  createHumanChallenge,
  extractAnonymousNetworkHint,
  generateRecoveryCode,
  hashRateLimitBucket,
  parseCookieValue,
  randomHex,
  sha256Hex,
  verifyHumanChallenge,
} from "./tellio-crypto.server";
import { dispatchOwnerNotification, sendWebPush } from "./tellio-notifications.server";
import {
  containsSelfHarmSignal,
  evaluateMessageModeration,
  formatIdentityLabel,
  generateAliasFromHex,
  matchEscalationRules,
  normalizeHandle,
  normalizeRecoveryCode,
  normalizeSlug,
  suggestCategoryByKeywords,
  validateIdentityChoice,
  validateStructuredFormAnswers,
  type AccessMode,
  type FeedVisibility,
  type IdentityMode,
  type LinkType,
  type StructuredFormAnswers,
  type StructuredFormField,
} from "./tellio-rules";
import {
  checkAndRecordRateLimit,
  resolveActorFromHeaders,
  type PublicSenderPageContext,
  type PublishedFeedItem,
  type SubmitRespondentMessageResult,
} from "./tellio-store.server";

export async function pgDispatchPushToUser(userId: string, linkTitle: string) {
  const { data: prefs } = await supabaseAdmin
    .from("notification_prefs")
    .select("push_enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (prefs && !prefs.push_enabled) return;

  const { data: subs } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);

  for (const sub of subs ?? []) {
    const status = await sendWebPush(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      { title: "Tellio", body: `New message on "${linkTitle}"`, url: "/app/inbox" },
    );
    if (status === "gone") {
      await supabaseAdmin.from("push_subscriptions").delete().eq("id", sub.id);
    }
  }
}

export async function pgGetPublicProfilePageData(rawHandle: string) {
  const handle = normalizeHandle(rawHandle);
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, handle, display_name, bio, avatar_url, theme_color, created_at")
    .eq("handle", handle)
    .maybeSingle();

  if (profile) {
    const { data: links } = await supabaseAdmin
      .from("links")
      .select("id, slug, title, prompt, type, allowed_identities, access, feed_visibility, status")
      .eq("owner_id", profile.id)
      .is("organization_id", null)
      .eq("status", "active")
      .order("created_at", { ascending: true });

    return {
      ownerType: "personal" as const,
      handle: profile.handle ?? handle,
      displayName: profile.display_name,
      bio: profile.bio,
      avatarUrl: profile.avatar_url,
      brandColor: profile.theme_color || "#00C7B7",
      links: (links ?? []).map((l) => ({
        id: l.id,
        slug: l.slug,
        title: l.title,
        prompt: l.prompt,
        type: l.type as LinkType,
        allowed_identities: l.allowed_identities as IdentityMode[],
        access: l.access as AccessMode,
        feed_visibility: l.feed_visibility as FeedVisibility,
        status: l.status as "active" | "paused",
      })),
    };
  }

  const { data: org } = await supabaseAdmin
    .from("organizations")
    .select("*")
    .eq("slug", handle)
    .maybeSingle();

  if (!org) return null;

  const { data: orgLinks } = await supabaseAdmin
    .from("links")
    .select("id, slug, title, prompt, type, allowed_identities, access, feed_visibility, status")
    .eq("organization_id", org.id)
    .eq("status", "active")
    .order("created_at", { ascending: true });

  return {
    ownerType: "organization" as const,
    handle: org.slug,
    displayName: org.name,
    bio: org.welcome_message,
    avatarUrl: org.logo_url,
    brandColor: org.brand_color || "#00C7B7",
    links: (orgLinks ?? []).map((l) => ({
      id: l.id,
      slug: l.slug,
      title: l.title,
      prompt: l.prompt,
      type: l.type as LinkType,
      allowed_identities: l.allowed_identities as IdentityMode[],
      access: l.access as AccessMode,
      feed_visibility: l.feed_visibility as FeedVisibility,
      status: l.status as "active" | "paused",
    })),
  };
}

export async function pgGetPublicSenderPageData(params: {
  handle: string;
  slug: string;
  cookieHeader: string | null;
}): Promise<PublicSenderPageContext | null> {
  const cleanHandle = normalizeHandle(params.handle);
  const cleanSlug = normalizeSlug(params.slug);
  const rawDeviceToken = parseCookieValue(params.cookieHeader, "tellio_device");
  const challenge = await createHumanChallenge();

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("handle", cleanHandle)
    .maybeSingle();

  const { data: org } = !profile
    ? await supabaseAdmin.from("organizations").select("*").eq("slug", cleanHandle).maybeSingle()
    : { data: null };

  if (!profile && !org) return null;

  const linkQuery = supabaseAdmin.from("links").select("*").eq("slug", cleanSlug);
  const { data: link } = profile
    ? await linkQuery.eq("owner_id", profile.id).is("organization_id", null).maybeSingle()
    : await linkQuery.eq("organization_id", org!.id).maybeSingle();

  if (!link) return null;

  const { data: formRow } = link.form_id
    ? await supabaseAdmin.from("form_templates").select("*").eq("id", link.form_id).maybeSingle()
    : { data: null };

  let previewAlias = "Blue Fox";
  let hasOpenPrivateThread = false;

  if (rawDeviceToken) {
    const scopedHash = await sha256Hex(`${link.id}:${rawDeviceToken}`);
    previewAlias = generateAliasFromHex(scopedHash);
    const { data: existingIdentity } = await supabaseAdmin
      .from("respondent_identities")
      .select("id, alias")
      .eq("link_id", link.id)
      .eq("device_token_hash", scopedHash)
      .maybeSingle();

    if (existingIdentity) {
      previewAlias = existingIdentity.alias;
      const { count } = await supabaseAdmin
        .from("threads")
        .select("id", { count: "exact", head: true })
        .eq("link_id", link.id)
        .eq("type", "private")
        .eq("respondent_identity_id", existingIdentity.id)
        .in("state", ["open", "pending"]);
      hasOpenPrivateThread = (count ?? 0) > 0;
    }
  } else {
    previewAlias = generateAliasFromHex(await sha256Hex(`${link.id}:preview`));
  }

  let publishedFeed: PublishedFeedItem[] = [];
  if (link.type === "group_feed" && link.feed_visibility === "curated") {
    const { data: feedThread } = await supabaseAdmin
      .from("threads")
      .select("id")
      .eq("link_id", link.id)
      .eq("type", "feed")
      .maybeSingle();

    if (feedThread) {
      const { data: pubMsgs } = await supabaseAdmin
        .from("messages")
        .select("*")
        .eq("thread_id", feedThread.id)
        .eq("state", "published")
        .is("deleted_at", null)
        .order("created_at", { ascending: true });

      const identIds = Array.from(
        new Set((pubMsgs ?? []).map((m) => m.identity_id).filter((v): v is string => Boolean(v))),
      );
      const { data: idents } =
        identIds.length > 0
          ? await supabaseAdmin
              .from("respondent_identities")
              .select("id, alias, display_name, identity_mode")
              .in("id", identIds)
          : { data: [] };
      const identMap = new Map((idents ?? []).map((i) => [i.id, i]));

      publishedFeed = (pubMsgs ?? []).map((m) => {
        const ident = m.identity_id ? identMap.get(m.identity_id) : undefined;
        const senderLabel =
          m.sender_type === "respondent"
            ? ident
              ? formatIdentityLabel(
                  ident.identity_mode as IdentityMode,
                  ident.alias,
                  ident.display_name,
                )
              : "Anonymous"
            : m.responder_label || (profile ? profile.display_name : org!.name);
        return {
          id: m.id,
          senderType: m.sender_type as "respondent" | "owner" | "member",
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
      type: link.type as LinkType,
      allowedIdentities: link.allowed_identities as IdentityMode[],
      access: link.access as AccessMode,
      feedVisibility: link.feed_visibility as FeedVisibility,
      status: link.status as "active" | "paused",
      defaultContinuity: (link.default_continuity as "continue" | "new") || "continue",
    },
    formTemplate: formRow
      ? {
          id: formRow.id,
          name: formRow.name,
          description: formRow.description,
          fields: (formRow.fields as unknown as StructuredFormField[]) ?? [],
        }
      : null,
    deviceContinuity: { previewAlias, hasOpenPrivateThread },
    publishedFeed,
    challenge,
  };
}

export async function pgSubmitRespondentMessage(params: {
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
  const ipLimit = await checkAndRecordRateLimit(
    await hashRateLimitBucket("send_ip", netHint),
    catalog.settings.rate_limit_ip_5m,
    300,
  );
  if (!ipLimit.allowed) {
    throw new Error(
      "Too many messages sent recently. Please wait a few minutes before sending again.",
    );
  }

  const cleanHandle = normalizeHandle(params.handle);
  const cleanSlug = normalizeSlug(params.slug);
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("handle", cleanHandle)
    .maybeSingle();
  const { data: org } = !profile
    ? await supabaseAdmin.from("organizations").select("*").eq("slug", cleanHandle).maybeSingle()
    : { data: null };
  if (!profile && !org) throw new Error("Destination profile not found.");

  const linkQuery = supabaseAdmin.from("links").select("*").eq("slug", cleanSlug);
  const { data: link } = profile
    ? await linkQuery.eq("owner_id", profile.id).is("organization_id", null).maybeSingle()
    : await linkQuery.eq("organization_id", org!.id).maybeSingle();

  if (!link) throw new Error("This link could not be found.");
  if (link.status !== "active") {
    throw new Error("This link is currently paused by its owner and not accepting new messages.");
  }

  const linkFlood = await checkAndRecordRateLimit(
    await hashRateLimitBucket(`link_flood:${link.id}`, "global"),
    link.auto_pause_limit,
    3600,
  );
  if (!linkFlood.allowed) {
    await supabaseAdmin.from("links").update({ status: "paused" }).eq("id", link.id);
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
  if (!identityValidation.ok) throw new Error(identityValidation.error);

  let validatedForm: StructuredFormAnswers | null = null;
  if (link.form_id) {
    const { data: formTpl } = await supabaseAdmin
      .from("form_templates")
      .select("fields")
      .eq("id", link.form_id)
      .maybeSingle();
    if (formTpl) {
      const fields = (formTpl.fields as unknown as StructuredFormField[]) ?? [];
      const formCheck = validateStructuredFormAnswers(fields, params.formAnswers);
      if (!formCheck.ok) throw new Error(formCheck.error);
      if (Object.keys(formCheck.sanitized).length > 0) validatedForm = formCheck.sanitized;
    }
  }

  const existingCookieToken = parseCookieValue(params.headers.get("cookie"), "tellio_device");
  const deviceToken = existingCookieToken || randomHex(24);
  const deviceTokenToSet = existingCookieToken ? null : deviceToken;

  const scopedDeviceHash = await sha256Hex(`${link.id}:${deviceToken}`);
  const devLimit = await checkAndRecordRateLimit(
    await hashRateLimitBucket(`send_dev:${link.id}`, scopedDeviceHash),
    catalog.settings.rate_limit_device_5m,
    300,
  );
  if (!devLimit.allowed) {
    throw new Error(
      "Slow down slightly — you've sent several messages on this link in the last few minutes.",
    );
  }

  const { data: existingIdent } = await supabaseAdmin
    .from("respondent_identities")
    .select("*")
    .eq("link_id", link.id)
    .eq("device_token_hash", scopedDeviceHash)
    .maybeSingle();

  if (existingIdent?.blocked) {
    throw new Error("You can no longer send messages on this link.");
  }

  let identity = existingIdent;
  if (!identity) {
    const { data: insertedIdent, error: identErr } = await supabaseAdmin
      .from("respondent_identities")
      .insert({
        link_id: link.id,
        device_token_hash: scopedDeviceHash,
        alias: generateAliasFromHex(scopedDeviceHash),
        display_name: identityValidation.cleanName,
        identity_mode: params.identityMode,
      })
      .select("*")
      .single();
    if (identErr || !insertedIdent) {
      throw new Error(identErr?.message ?? "Failed to assign sender alias.");
    }
    identity = insertedIdent;
  } else {
    const { data: updatedIdent } = await supabaseAdmin
      .from("respondent_identities")
      .update({
        identity_mode: params.identityMode,
        display_name: identityValidation.cleanName,
      })
      .eq("id", identity.id)
      .select("*")
      .single();
    if (updatedIdent) identity = updatedIdent;
  }

  const { data: existingIdem } = await supabaseAdmin
    .from("messages")
    .select("id, state")
    .eq("idempotency_key", params.idempotencyKey)
    .maybeSingle();

  if (existingIdem) {
    return {
      ok: true,
      deviceTokenToSet,
      threadType: link.type === "group_feed" ? "feed" : "private",
      threadState: "open",
      moderationState:
        existingIdem.state === "published"
          ? "visible"
          : (existingIdem.state as "visible" | "pending_review" | "hidden"),
      aliasAssigned: identity.alias,
      privateThreadSecret: null,
      recoveryCodeDisplay: null,
      continuedExistingThread: true,
      selfHarmSupport: containsSelfHarmSignal(cleanBody),
    };
  }

  const modResult = evaluateMessageModeration(cleanBody, [
    ...catalog.settings.global_blocked_keywords,
    ...link.keyword_filters,
  ]);
  const selfHarmSupport = containsSelfHarmSignal(cleanBody);
  const publicLabel = formatIdentityLabel(
    identity.identity_mode as IdentityMode,
    identity.alias,
    identity.display_name,
  );

  let targetThreadId: string;
  const targetThreadType: "private" | "feed" = link.type === "group_feed" ? "feed" : "private";
  let targetThreadState: "pending" | "open" = "open";
  let privateThreadSecret: string | null = null;
  let recoveryCodeDisplay: string | null = null;
  let continuedExistingThread = false;

  if (link.type === "group_feed") {
    const { data: feedThread } = await supabaseAdmin
      .from("threads")
      .select("id")
      .eq("link_id", link.id)
      .eq("type", "feed")
      .maybeSingle();

    if (feedThread) {
      targetThreadId = feedThread.id;
    } else {
      const { data: newFeed, error: feedErr } = await supabaseAdmin
        .from("threads")
        .insert({ link_id: link.id, type: "feed", public_label: link.title, state: "open" })
        .select("id")
        .single();
      if (feedErr || !newFeed) throw new Error("Failed to open feed thread.");
      targetThreadId = newFeed.id;
    }
  } else {
    let existingPrivate: { id: string; state: string } | null = null;
    if (params.continuityMode === "continue") {
      const { data: foundThread } = await supabaseAdmin
        .from("threads")
        .select("id, state")
        .eq("link_id", link.id)
        .eq("type", "private")
        .eq("respondent_identity_id", identity.id)
        .in("state", ["open", "pending"])
        .order("last_message_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      existingPrivate = foundThread;
    }

    if (existingPrivate) {
      continuedExistingThread = true;
      targetThreadId = existingPrivate.id;
      targetThreadState = existingPrivate.state === "pending" ? "pending" : "open";
      await supabaseAdmin
        .from("threads")
        .update({ public_label: publicLabel })
        .eq("id", existingPrivate.id);
    } else {
      privateThreadSecret = randomHex(20);
      const recovery = generateRecoveryCode();
      recoveryCodeDisplay = recovery.display;

      let suggestedCat: string | null = null;
      if (link.organization_id) {
        const { data: orgCats } = await supabaseAdmin
          .from("categories")
          .select("id, keywords")
          .eq("organization_id", link.organization_id);
        suggestedCat = suggestCategoryByKeywords(cleanBody, orgCats ?? []);
      }

      targetThreadState = link.access === "approval_first" ? "pending" : "open";
      const { data: createdThread, error: thErr } = await supabaseAdmin
        .from("threads")
        .insert({
          link_id: link.id,
          type: "private",
          respondent_identity_id: identity.id,
          public_label: publicLabel,
          state: targetThreadState,
          workflow_status: "new",
          category_id: suggestedCat,
          secret_hash: await sha256Hex(privateThreadSecret),
          recovery_code_hash: await sha256Hex(recovery.normalized),
        })
        .select("id")
        .single();

      if (thErr || !createdThread) {
        throw new Error(thErr?.message ?? "Failed to start conversation.");
      }
      targetThreadId = createdThread.id;
    }
  }

  const { error: msgErr } = await supabaseAdmin.from("messages").insert({
    thread_id: targetThreadId,
    sender_type: "respondent",
    identity_id: identity.id,
    body: cleanBody,
    form_response: (validatedForm as unknown as Json) ?? null,
    state: modResult.state,
    moderation_score: modResult.score,
    idempotency_key: params.idempotencyKey,
  });
  if (msgErr) throw new Error(msgErr.message);

  if (link.organization_id) {
    const { data: rules } = await supabaseAdmin
      .from("escalation_rules")
      .select("*")
      .eq("organization_id", link.organization_id);
    for (const rule of matchEscalationRules(cleanBody, rules ?? [])) {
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
  } else {
    const [{ data: ownerAuth }, { data: prefs }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(link.owner_id),
      supabaseAdmin
        .from("notification_prefs")
        .select("*")
        .eq("user_id", link.owner_id)
        .maybeSingle(),
    ]);
    const ownerEmail = ownerAuth.user?.email;
    if (ownerEmail && (!prefs || prefs.email_enabled)) {
      void dispatchOwnerNotification({
        recipientEmail: ownerEmail,
        recipientName: profile?.display_name ?? "Owner",
        linkTitle: link.title,
        deepLinkPath: "/app/inbox",
        showPreview: Boolean(prefs?.show_message_preview),
        previewSnippet: cleanBody,
      });
    }
  }
  void pgDispatchPushToUser(link.owner_id, link.title);

  return {
    ok: true,
    deviceTokenToSet,
    threadType: targetThreadType,
    threadState: targetThreadState,
    moderationState: modResult.state,
    aliasAssigned: identity.alias,
    privateThreadSecret,
    recoveryCodeDisplay,
    continuedExistingThread,
    selfHarmSupport,
  };
}

async function pgFindPrivateThread(token: string, lookupBy: "secret" | "recovery") {
  if (lookupBy === "secret") {
    const hash = await sha256Hex(token.trim());
    const { data } = await supabaseAdmin
      .from("threads")
      .select("*")
      .eq("type", "private")
      .eq("secret_hash", hash)
      .maybeSingle();
    return data;
  }
  const normalized = normalizeRecoveryCode(token);
  if (normalized.length < 6) return null;
  const hash = await sha256Hex(normalized);
  const { data } = await supabaseAdmin
    .from("threads")
    .select("*")
    .eq("type", "private")
    .eq("recovery_code_hash", hash)
    .maybeSingle();
  return data;
}

export async function pgGetRespondentPrivateThread(params: {
  headers: Headers;
  token: string;
  lookupBy: "secret" | "recovery";
}) {
  const netHint = extractAnonymousNetworkHint(params.headers);
  const rl = await checkAndRecordRateLimit(
    await hashRateLimitBucket("thread_lookup", netHint),
    30,
    300,
  );
  if (!rl.allowed) {
    throw new Error("Too many lookup attempts. Please wait a moment and try again.");
  }

  const thread = await pgFindPrivateThread(params.token, params.lookupBy);
  if (!thread) return null;

  const { data: link } = await supabaseAdmin
    .from("links")
    .select("*")
    .eq("id", thread.link_id)
    .maybeSingle();
  if (!link) return null;

  const [{ data: profile }, { data: org }, { data: identity }, { data: msgs }] = await Promise.all([
    supabaseAdmin.from("profiles").select("*").eq("id", link.owner_id).maybeSingle(),
    link.organization_id
      ? supabaseAdmin.from("organizations").select("*").eq("id", link.organization_id).maybeSingle()
      : Promise.resolve({ data: null }),
    thread.respondent_identity_id
      ? supabaseAdmin
          .from("respondent_identities")
          .select("alias")
          .eq("id", thread.respondent_identity_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabaseAdmin
      .from("messages")
      .select("*")
      .eq("thread_id", thread.id)
      .neq("state", "hidden")
      .order("created_at", { ascending: true }),
  ]);

  return {
    threadId: thread.id,
    state: (thread.state === "blocked" ? "closed" : thread.state) as "pending" | "open" | "closed",
    respondentLabel: thread.public_label || identity?.alias || "Anonymous",
    ownerDisplayName: org ? org.name : (profile?.display_name ?? "Owner"),
    ownerHandle: org ? org.slug : (profile?.handle ?? ""),
    brandColor: org ? org.brand_color : (profile?.theme_color ?? "#00C7B7"),
    linkTitle: link.title,
    linkSlug: link.slug,
    messages: (msgs ?? []).map((m) => ({
      id: m.id,
      senderType: m.sender_type as "respondent" | "owner" | "member",
      senderLabel:
        m.sender_type === "respondent"
          ? thread.public_label || identity?.alias || "You"
          : m.responder_label ||
            (org ? link.responder_voice || org.name : profile?.display_name || "Owner"),
      body: m.deleted_at ? "Message deleted by sender." : m.body,
      deleted: Boolean(m.deleted_at),
      formResponse: (m.form_response as StructuredFormAnswers | null) ?? null,
      createdAt: m.created_at,
    })),
  };
}

export async function pgReplyAsRespondentInThread(params: {
  headers: Headers;
  token: string;
  lookupBy: "secret" | "recovery";
  body: string;
  idempotencyKey: string;
}) {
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
  if (!rl.allowed) throw new Error("Please wait a moment before sending another message.");

  const thread = await pgFindPrivateThread(params.token, params.lookupBy);
  if (!thread) throw new Error("Thread not found.");
  if (thread.state === "closed" || thread.state === "blocked") {
    throw new Error("This conversation has been closed and is no longer accepting replies.");
  }

  const { data: link } = await supabaseAdmin
    .from("links")
    .select("*")
    .eq("id", thread.link_id)
    .maybeSingle();
  if (!link || link.status !== "active") throw new Error("This link is currently paused.");

  if (thread.respondent_identity_id) {
    const { data: ident } = await supabaseAdmin
      .from("respondent_identities")
      .select("blocked")
      .eq("id", thread.respondent_identity_id)
      .maybeSingle();
    if (ident?.blocked) throw new Error("You can no longer send messages on this link.");
  }

  const { data: existingIdem } = await supabaseAdmin
    .from("messages")
    .select("id")
    .eq("idempotency_key", params.idempotencyKey)
    .maybeSingle();
  if (existingIdem) {
    return { ok: true, selfHarmSupport: containsSelfHarmSignal(cleanBody) };
  }

  const mod = evaluateMessageModeration(cleanBody, link.keyword_filters);
  await supabaseAdmin.from("messages").insert({
    thread_id: thread.id,
    sender_type: "respondent",
    identity_id: thread.respondent_identity_id,
    body: cleanBody,
    state: mod.state,
    moderation_score: mod.score,
    idempotency_key: params.idempotencyKey,
  });

  if (thread.workflow_status === "resolved") {
    await supabaseAdmin
      .from("threads")
      .update({ workflow_status: "in_progress" })
      .eq("id", thread.id);
  }

  void pgDispatchPushToUser(link.owner_id, link.title);
  return { ok: true, selfHarmSupport: containsSelfHarmSignal(cleanBody) };
}

export async function pgDeleteRespondentOwnMessage(params: {
  token: string;
  lookupBy: "secret" | "recovery";
  messageId: string;
}) {
  const thread = await pgFindPrivateThread(params.token, params.lookupBy);
  if (!thread) throw new Error("Thread not found.");

  await supabaseAdmin
    .from("messages")
    .update({
      deleted_at: new Date().toISOString(),
      body: "Message deleted by sender.",
    })
    .eq("id", params.messageId)
    .eq("thread_id", thread.id)
    .eq("sender_type", "respondent");

  return { ok: true };
}

export async function pgSavePushSubscription(
  headers: Headers,
  input: { endpoint: string; p256dh: string; auth: string; userAgent: string },
) {
  const actor = await resolveActorFromHeaders(headers);
  if (!actor) throw new Error("Unauthorized");
  if (!input.endpoint.startsWith("https://")) throw new Error("Invalid push endpoint.");

  await supabaseAdmin.from("push_subscriptions").upsert(
    {
      user_id: actor.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      user_agent: input.userAgent.slice(0, 160),
    },
    { onConflict: "endpoint" },
  );
  return { ok: true };
}

export async function pgRemovePushSubscription(headers: Headers, endpoint: string) {
  const actor = await resolveActorFromHeaders(headers);
  if (!actor) throw new Error("Unauthorized");
  await supabaseAdmin
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .eq("user_id", actor.userId);
  return { ok: true };
}
