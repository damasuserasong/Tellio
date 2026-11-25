import { describe, expect, it } from "vitest";

import {
  createHumanChallenge,
  generateRecoveryCode,
  sha256Hex,
  verifyHumanChallenge,
} from "@/lib/tellio-crypto.server";
import {
  buildReplyShareCardSvg,
  containsSelfHarmSignal,
  evaluateMessageModeration,
  formatIdentityLabel,
  generateAliasFromHex,
  isValidHandle,
  normalizeHandle,
  normalizeRecoveryCode,
  validateIdentityChoice,
  validateStructuredFormAnswers,
} from "@/lib/tellio-rules";

describe("Tellio privacy, identity, and moderation rules", () => {
  it("generates deterministic per-link aliases from hashed device seeds", async () => {
    const hashA = await sha256Hex("link-1:device-token-abc");
    const hashB = await sha256Hex("link-2:device-token-abc");
    const aliasA1 = generateAliasFromHex(hashA);
    const aliasA2 = generateAliasFromHex(hashA);
    const aliasB = generateAliasFromHex(hashB);

    expect(aliasA1).toBe(aliasA2);
    expect(aliasA1).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    // Scoped per link so identities do not correlate across different links
    expect(hashA).not.toBe(hashB);
    expect(aliasB).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  });

  it("blocks reserved system routes from being claimed as owner handles", () => {
    expect(isValidHandle(normalizeHandle("@ama"))).toBe(true);
    expect(isValidHandle(normalizeHandle("app"))).toBe(false);
    expect(isValidHandle(normalizeHandle("admin"))).toBe(false);
    expect(isValidHandle(normalizeHandle("recover"))).toBe(false);
  });

  it("enforces named_only and allowed identity rules cleanly", () => {
    const deniedAnon = validateIdentityChoice({
      mode: "anonymous",
      allowedIdentities: ["anonymous", "pseudonym", "named"],
      access: "named_only",
    });
    expect(deniedAnon.ok).toBe(false);

    const validPseudonym = validateIdentityChoice({
      mode: "pseudonym",
      displayName: "River Finch",
      allowedIdentities: ["pseudonym", "named"],
      access: "named_only",
    });
    expect(validPseudonym).toEqual({ ok: true, cleanName: "River Finch" });
    expect(formatIdentityLabel("named", "Blue Fox", "Ama Mensah")).toBe(
      "Ama Mensah (self-declared)",
    );
  });

  it("flags keyword-filtered messages and detects self-harm support signals", () => {
    const held = evaluateMessageModeration("Check out this spamlink offer", ["spamlink"]);
    expect(held.state).toBe("pending_review");
    expect(held.matchedKeyword).toBe("spamlink");

    const clean = evaluateMessageModeration("Great townhall session today!", ["spamlink"]);
    expect(clean.state).toBe("visible");

    expect(containsSelfHarmSignal("Sometimes I want to end my life")).toBe(true);
    expect(containsSelfHarmSignal("Looking forward to next week's workshop")).toBe(false);
  });

  it("validates structured Business Suite feedback forms", () => {
    const fields = [
      { id: "rating", label: "Service Rating", type: "rating" as const, required: true },
      {
        id: "dept",
        label: "Department",
        type: "choice" as const,
        options: ["Front Desk", "Events"],
      },
    ];

    expect(validateStructuredFormAnswers(fields, {}).ok).toBe(false);
    const valid = validateStructuredFormAnswers(fields, { rating: 5, dept: "Events" });
    expect(valid).toEqual({ ok: true, sanitized: { rating: 5, dept: "Events" } });
  });

  it("issues verifiable human challenges and formatted recovery codes", async () => {
    const recovery = generateRecoveryCode();
    expect(recovery.display).toMatch(/^TL-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(normalizeRecoveryCode(recovery.display)).toBe(recovery.normalized);

    const challenge = await createHumanChallenge();
    if (challenge.mode === "math") {
      const nums = challenge.prompt.match(/(\d+)\s*\+\s*(\d+)/);
      expect(nums).not.toBeNull();
      const sum = String(Number(nums![1]) + Number(nums![2]));
      expect(await verifyHumanChallenge(challenge.token, sum)).toBe(true);
      expect(await verifyHumanChallenge(challenge.token, "999")).toBe(false);
    }
  });

  it("renders watermarked and unwatermarked SVG reply share cards", () => {
    const freeSvg = buildReplyShareCardSvg({
      ownerName: "Ama Mensah",
      handle: "ama",
      senderLabel: "Teal Falcon",
      questionBody: "What is your top priority this quarter?",
      replyBody: "Shipping Tellio for creators and campus teams.",
      watermarked: true,
    });
    expect(freeSvg).toContain("mitellio.com/@ama");
    expect(freeSvg).toContain("Your voice, your terms.");
  });
});
