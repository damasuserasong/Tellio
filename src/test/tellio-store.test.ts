import { describe, expect, it } from "vitest";

import {
  deleteRespondentOwnMessage,
  getOrganizationSuiteData,
  getPublicSenderPageData,
  getRespondentPrivateThread,
  manageOrganizationConfig,
  postOwnerOrMemberReply,
  registerOrSignInAccount,
  replyAsRespondentInThread,
  submitRespondentMessage,
} from "@/lib/tellio-store.server";

describe("Tellio end-to-end messaging, continuity, and Business Suite store", () => {
  it("supports anonymous sending, recovery code lookup, two-way replies, and tombstoning", async () => {
    const senderCtx = await getPublicSenderPageData({
      handle: "ama",
      slug: "honest-notes",
      cookieHeader: null,
    });
    expect(senderCtx).not.toBeNull();

    const nums = senderCtx!.challenge.prompt.match(/(\d+)\s*\+\s*(\d+)/);
    const answer = String(Number(nums![1]) + Number(nums![2]));

    const sent = await submitRespondentMessage({
      headers: new Headers(),
      handle: "ama",
      slug: "honest-notes",
      identityMode: "anonymous",
      body: "Candid note from automated integration test.",
      continuityMode: "new",
      challengeToken: senderCtx!.challenge.token,
      challengeAnswer: answer,
      idempotencyKey: `test-idem-${Date.now()}`,
    });

    expect(sent.ok).toBe(true);
    expect(sent.privateThreadSecret).toBeTruthy();
    expect(sent.recoveryCodeDisplay).toMatch(/^TL-/);

    // Respondent looks up private thread via recovery code
    const recovered = await getRespondentPrivateThread({
      headers: new Headers(),
      token: sent.recoveryCodeDisplay!,
      lookupBy: "recovery",
    });
    expect(recovered).not.toBeNull();
    expect(recovered!.messages.some((m) => m.body.includes("Candid note"))).toBe(true);

    // Owner replies to the thread
    const demoAuth = await registerOrSignInAccount({
      mode: "demo",
      email: "founder@mitellio.com",
    });
    const ownerHeaders = new Headers({ "x-tellio-session": demoAuth.sessionToken });

    await postOwnerOrMemberReply(ownerHeaders, {
      threadId: recovered!.threadId,
      body: "Thanks for sharing this — received loud and clear!",
    });

    // Respondent follows up via secret link and then deletes their follow-up
    await replyAsRespondentInThread({
      headers: new Headers(),
      token: sent.privateThreadSecret!,
      lookupBy: "secret",
      body: "Temporary follow-up to tombstone.",
      idempotencyKey: `followup-${Date.now()}`,
    });

    const afterFollowup = await getRespondentPrivateThread({
      headers: new Headers(),
      token: sent.privateThreadSecret!,
      lookupBy: "secret",
    });
    expect(afterFollowup!.messages.length).toBe(3);

    const lastRespondentMsg = afterFollowup!.messages.at(-1)!;
    await deleteRespondentOwnMessage({
      token: sent.privateThreadSecret!,
      lookupBy: "secret",
      messageId: lastRespondentMsg.id,
    });

    const afterTombstone = await getRespondentPrivateThread({
      headers: new Headers(),
      token: sent.privateThreadSecret!,
      lookupBy: "secret",
    });
    expect(afterTombstone!.messages.at(-1)?.deleted).toBe(true);
  });

  it("exports audited Business Suite CSV reports with zero respondent device/secret hashes", async () => {
    const demoAuth = await registerOrSignInAccount({
      mode: "demo",
      email: "founder@mitellio.com",
    });
    const ownerHeaders = new Headers({ "x-tellio-session": demoAuth.sessionToken });

    const suite = await getOrganizationSuiteData(ownerHeaders, "erasong-hub");
    expect(suite).not.toBeNull();

    const exported = await manageOrganizationConfig(ownerHeaders, {
      kind: "export_csv",
      organizationId: suite!.organization.id,
    });
    expect("csv" in exported && typeof exported.csv === "string").toBe(true);
    if ("csv" in exported && typeof exported.csv === "string") {
      expect(exported.csv).toContain("department_link");
      expect(exported.csv).not.toContain("device_token_hash");
      expect(exported.csv).not.toContain("secret_hash");
    }
  });
});
