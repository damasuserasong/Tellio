import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import type {
  AccessMode,
  FeedVisibility,
  IdentityMode,
  LinkType,
  OrgRole,
  PlanTier,
  StructuredFormAnswers,
  StructuredFormField,
  WorkflowStatus,
} from "./tellio-rules";

export const authSessionFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      mode: "signup" | "signin" | "demo";
      email: string;
      password?: string | undefined;
      displayName?: string | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { registerOrSignInAccount } = await import("./tellio-store.server");
    return registerOrSignInAccount(data);
  });

export const getViewerFn = createServerFn({ method: "GET", strict: false }).handler(async () => {
  const req = getRequest();
  const { getViewerState } = await import("./tellio-store.server");
  return getViewerState(req.headers);
});

export const checkHandleFn = createServerFn({ method: "GET", strict: false })
  .validator((input: { handle: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { checkHandleAvailability, resolveActorFromHeaders } =
      await import("./tellio-store.server");
    const actor = await resolveActorFromHeaders(req.headers);
    return checkHandleAvailability(data.handle, actor?.userId);
  });

export const completeOnboardingFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      handle: string;
      displayName: string;
      bio: string;
      ageConfirmed: boolean;
      linkSlug: string;
      linkTitle: string;
      linkPrompt: string;
      linkType: LinkType;
      allowedIdentities: IdentityMode[];
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { completeOwnerOnboarding } = await import("./tellio-store.server");
    return completeOwnerOnboarding(req.headers, data);
  });

export const getPublicProfileFn = createServerFn({ method: "GET", strict: false })
  .validator((input: { handle: string }) => input)
  .handler(async ({ data }) => {
    const { getPublicProfilePageData } = await import("./tellio-store.server");
    return getPublicProfilePageData(data.handle);
  });

export const getPublicSenderFn = createServerFn({ method: "GET", strict: false })
  .validator((input: { handle: string; slug: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { getPublicSenderPageData } = await import("./tellio-store.server");
    return getPublicSenderPageData({
      handle: data.handle,
      slug: data.slug,
      cookieHeader: req.headers.get("cookie"),
    });
  });

export const sendRespondentMessageFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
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
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { submitRespondentMessage } = await import("./tellio-store.server");
    const { buildDeviceCookieHeader } = await import("./tellio-crypto.server");

    const result = await submitRespondentMessage({
      headers: req.headers,
      ...data,
    });

    if (result.deviceTokenToSet) {
      const isHttps = req.url.startsWith("https://");
      setResponseHeader("set-cookie", buildDeviceCookieHeader(result.deviceTokenToSet, isHttps));
    }

    return {
      ok: result.ok,
      threadType: result.threadType,
      threadState: result.threadState,
      moderationState: result.moderationState,
      aliasAssigned: result.aliasAssigned,
      privateThreadSecret: result.privateThreadSecret,
      recoveryCodeDisplay: result.recoveryCodeDisplay,
      continuedExistingThread: result.continuedExistingThread,
      selfHarmSupport: result.selfHarmSupport,
    };
  });

export const getPrivateThreadFn = createServerFn({ method: "GET", strict: false })
  .validator((input: { token: string; lookupBy: "secret" | "recovery" }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { getRespondentPrivateThread } = await import("./tellio-store.server");
    return getRespondentPrivateThread({
      headers: req.headers,
      token: data.token,
      lookupBy: data.lookupBy,
    });
  });

export const replyPrivateThreadFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      token: string;
      lookupBy: "secret" | "recovery";
      body: string;
      idempotencyKey: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { replyAsRespondentInThread } = await import("./tellio-store.server");
    return replyAsRespondentInThread({
      headers: req.headers,
      ...data,
    });
  });

export const deleteRespondentMessageFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: { token: string; lookupBy: "secret" | "recovery"; messageId: string }) => input,
  )
  .handler(async ({ data }) => {
    const { deleteRespondentOwnMessage } = await import("./tellio-store.server");
    return deleteRespondentOwnMessage(data);
  });

export const getOwnerDashboardFn = createServerFn({ method: "GET", strict: false }).handler(
  async () => {
    const req = getRequest();
    const { getOwnerDashboardData } = await import("./tellio-store.server");
    return getOwnerDashboardData(req.headers);
  },
);

export const saveLinkFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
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
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { saveOwnerLink } = await import("./tellio-store.server");
    return saveOwnerLink(req.headers, data);
  });

export const setLinkStatusFn = createServerFn({ method: "POST", strict: false })
  .validator((input: { linkId: string; status: "active" | "paused" }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { setLinkStatus } = await import("./tellio-store.server");
    return setLinkStatus(req.headers, data.linkId, data.status);
  });

export const generateQrFn = createServerFn({ method: "POST", strict: false })
  .validator((input: { url: string; darkColor?: string }) => input)
  .handler(async ({ data }) => {
    const { generateQrCodeData } = await import("./tellio-store.server");
    return generateQrCodeData(data.url, data.darkColor);
  });

export const markThreadReadFn = createServerFn({ method: "POST", strict: false })
  .validator((input: { threadId: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { markThreadRead } = await import("./tellio-store.server");
    return markThreadRead(req.headers, data.threadId);
  });

export const postOwnerReplyFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      threadId: string;
      body: string;
      replyToId?: string | null;
      publishInFeed?: boolean;
      responderVoiceOverride?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { postOwnerOrMemberReply } = await import("./tellio-store.server");
    return postOwnerOrMemberReply(req.headers, data);
  });

export const updateThreadControlsFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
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
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { updateThreadControls } = await import("./tellio-store.server");
    return updateThreadControls(req.headers, data);
  });

export const updateMessageControlsFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      messageId: string;
      action: "approve" | "hide" | "publish" | "unpublish" | "pin" | "unpin" | "toggle_answered";
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { updateMessageControls } = await import("./tellio-store.server");
    return updateMessageControls(req.headers, data);
  });

export const submitReportFn = createServerFn({ method: "POST", strict: false })
  .validator((input: { messageId: string; reason: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { submitAbuseReport } = await import("./tellio-store.server");
    return submitAbuseReport(req.headers, data);
  });

export const updateOwnerSettingsFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      displayName: string;
      bio: string;
      themeColor: string;
      plan: string;
      pushEnabled: boolean;
      emailEnabled: boolean;
      digestFrequency: "instant" | "daily" | "weekly" | "off";
      showMessagePreview: boolean;
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { updateOwnerSettings } = await import("./tellio-store.server");
    return updateOwnerSettings(req.headers, data);
  });

export const createOrganizationFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: { name: string; slug: string; brandColor: string; welcomeMessage: string }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { createBusinessOrganization } = await import("./tellio-store.server");
    return createBusinessOrganization(req.headers, data);
  });

export const getOrganizationSuiteFn = createServerFn({ method: "GET", strict: false })
  .validator((input: { orgSlug: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { getOrganizationSuiteData } = await import("./tellio-store.server");
    return getOrganizationSuiteData(req.headers, data.orgSlug);
  });

export const manageOrganizationFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (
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
    ) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { manageOrganizationConfig } = await import("./tellio-store.server");
    return manageOrganizationConfig(req.headers, data);
  });

export const getAdminQueueFn = createServerFn({ method: "GET", strict: false }).handler(
  async () => {
    const req = getRequest();
    const { getPlatformAdminQueue } = await import("./tellio-store.server");
    return getPlatformAdminQueue(req.headers);
  },
);

export const resolveAdminReportFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      reportId: string;
      status: "resolved" | "dismissed";
      hideMessage?: boolean;
      pauseLink?: boolean;
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { resolvePlatformReport } = await import("./tellio-store.server");
    return resolvePlatformReport(req.headers, data);
  });

export const startCheckoutFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      provider: "paystack" | "stripe";
      plan: string;
      interval?: "monthly" | "yearly" | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { resolveActorFromHeaders } = await import("./tellio-store.server");
    const actor = await resolveActorFromHeaders(req.headers);
    if (!actor) throw new Error("Unauthorized");
    const { createCheckoutSession } = await import("./tellio-billing.server");
    return createCheckoutSession({ ...data, userId: actor.userId, email: actor.email });
  });

export const getBillingProvidersFn = createServerFn({ method: "GET", strict: false }).handler(
  async () => {
    const { getConfiguredProviders } = await import("./tellio-billing.server");
    return getConfiguredProviders();
  },
);

export const savePushSubscriptionFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: { endpoint: string; p256dh: string; auth: string; userAgent: string }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { savePushSubscription } = await import("./tellio-store.server");
    return savePushSubscription(req.headers, data);
  });

export const removePushSubscriptionFn = createServerFn({ method: "POST", strict: false })
  .validator((input: { endpoint: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { removePushSubscription } = await import("./tellio-store.server");
    return removePushSubscription(req.headers, data.endpoint);
  });

export const getPublicCatalogFn = createServerFn({ method: "GET", strict: false }).handler(
  async () => {
    const { getPublicPlatformCatalog } = await import("./tellio-cms.server");
    return getPublicPlatformCatalog();
  },
);

export const getPublicLegalDocFn = createServerFn({ method: "GET", strict: false })
  .validator((input: { slug: "anonymity" | "privacy" | "terms" }) => input)
  .handler(async ({ data }) => {
    const { getPublicLegalDoc } = await import("./tellio-cms.server");
    return getPublicLegalDoc(data.slug);
  });

export const getAdminControlPlaneFn = createServerFn({ method: "GET", strict: false }).handler(
  async () => {
    const req = getRequest();
    const { getAdminControlPlaneData } = await import("./tellio-cms.server");
    return getAdminControlPlaneData(req.headers);
  },
);

export const saveAdminPlanFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: Omit<import("./tellio-cms-defaults").PlanPackageRecord, "updated_at">) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { upsertPlatformPlan } = await import("./tellio-cms.server");
    return upsertPlatformPlan(req.headers, data);
  });

export const deleteAdminPlanFn = createServerFn({ method: "POST", strict: false })
  .validator((input: { planId: string }) => input)
  .handler(async ({ data }) => {
    const req = getRequest();
    const { deleteCustomPlatformPlan } = await import("./tellio-cms.server");
    return deleteCustomPlatformPlan(req.headers, data.planId);
  });

export const saveAdminSettingsFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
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
      helplines: import("./tellio-cms-defaults").CrisisHelpline[];
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { savePlatformSettings } = await import("./tellio-cms.server");
    return savePlatformSettings(req.headers, data);
  });

export const manageAdminPromptsFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (
      input:
        | { kind: "add"; text: string; category: "general" | "creator" | "campus" | "workplace" }
        | { kind: "toggle"; id: string; active: boolean }
        | { kind: "delete"; id: string },
    ) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { managePlatformPrompts } = await import("./tellio-cms.server");
    return managePlatformPrompts(req.headers, data);
  });

export const saveAdminLegalDocFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      slug: "anonymity" | "privacy" | "terms";
      title: string;
      subtitle: string;
      version: string;
      effective_date: string;
      sections: import("./tellio-cms-defaults").LegalDocSection[];
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { savePlatformLegalDoc } = await import("./tellio-cms.server");
    return savePlatformLegalDoc(req.headers, data);
  });

export const adminUpdateAccountFn = createServerFn({ method: "POST", strict: false })
  .validator(
    (input: {
      targetUserId: string;
      plan?: string | undefined;
      grantRole?: "admin" | "moderator" | null | undefined;
      revokeRole?: "admin" | "moderator" | null | undefined;
      note?: string | undefined;
    }) => input,
  )
  .handler(async ({ data }) => {
    const req = getRequest();
    const { adminUpdateAccountAccess } = await import("./tellio-cms.server");
    return adminUpdateAccountAccess(req.headers, data);
  });
