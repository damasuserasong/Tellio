export type IdentityMode = "anonymous" | "pseudonym" | "named";
export type LinkType = "private_threads" | "group_feed";
export type AccessMode = "open" | "approval_first" | "named_only";
export type FeedVisibility = "owner_only" | "curated";
export type PlanTier = "free" | "pro" | "business";
export type WorkflowStatus = "new" | "in_progress" | "resolved";
export type OrgRole = "admin" | "responder" | "viewer";

export interface StructuredFormField {
  id: string;
  label: string;
  type: "rating" | "choice" | "short_text";
  required?: boolean;
  options?: string[];
}

export type StructuredFormAnswers = Record<string, string | number>;

const ADJECTIVES = [
  "Amber",
  "Azure",
  "Blue",
  "Bright",
  "Calm",
  "Cedar",
  "Clear",
  "Coral",
  "Crisp",
  "Dusk",
  "Echo",
  "Fern",
  "Gold",
  "Harbor",
  "Indigo",
  "Ivory",
  "Jade",
  "Kind",
  "Linen",
  "Maple",
  "Mint",
  "Misty",
  "Noble",
  "Olive",
  "Pearl",
  "Pine",
  "Quiet",
  "River",
  "Sage",
  "Silver",
  "Sunny",
  "Teal",
] as const;

const ANIMALS = [
  "Badger",
  "Crane",
  "Deer",
  "Dove",
  "Eagle",
  "Falcon",
  "Finch",
  "Fox",
  "Gecko",
  "Hawk",
  "Heron",
  "Ibex",
  "Jay",
  "Kestrel",
  "Koala",
  "Lark",
  "Lemur",
  "Lynx",
  "Marten",
  "Newt",
  "Oriole",
  "Osprey",
  "Otter",
  "Owl",
  "Panda",
  "Puffin",
  "Quail",
  "Robin",
  "Seal",
  "Swift",
  "Tern",
  "Wren",
] as const;

export const PROMPT_TEMPLATES = [
  "What is one thing I could do better this month?",
  "Ask me something you have been curious about.",
  "Share honest feedback you wish more people gave.",
  "What topic would you love to hear my take on?",
  "Tell me a win or lesson from your week.",
  "If you could give me one piece of candid advice, what would it be?",
  "What is working well right now, and what feels off?",
  "Leave a thoughtful question for the next conversation.",
] as const;

export const TIER_CAPABILITIES: Record<
  PlanTier,
  {
    maxPersonalLinks: number;
    allowsApprovalAndNamedModes: boolean;
    allowsCuratedFeed: boolean;
    watermarkedShareCards: boolean;
    allowsQrExport: boolean;
    allowsOrganizations: boolean;
  }
> = {
  free: {
    maxPersonalLinks: 1,
    allowsApprovalAndNamedModes: false,
    allowsCuratedFeed: false,
    watermarkedShareCards: true,
    allowsQrExport: false,
    allowsOrganizations: false,
  },
  pro: {
    maxPersonalLinks: 15,
    allowsApprovalAndNamedModes: true,
    allowsCuratedFeed: true,
    watermarkedShareCards: false,
    allowsQrExport: true,
    allowsOrganizations: false,
  },
  business: {
    maxPersonalLinks: 100,
    allowsApprovalAndNamedModes: true,
    allowsCuratedFeed: true,
    watermarkedShareCards: false,
    allowsQrExport: true,
    allowsOrganizations: true,
  },
};

export function pickRandomPrompt(current?: string): string {
  const candidates = PROMPT_TEMPLATES.filter((p) => p !== current);
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] ?? PROMPT_TEMPLATES[0];
}

export function generateAliasFromHex(seedHex: string): string {
  const clean = seedHex.replace(/[^a-f0-9]/gi, "").padEnd(8, "0");
  const a = parseInt(clean.slice(0, 4), 16) % ADJECTIVES.length;
  const b = parseInt(clean.slice(4, 8), 16) % ANIMALS.length;
  const adj = ADJECTIVES[a] ?? "Blue";
  const animal = ANIMALS[b] ?? "Fox";
  return `${adj} ${animal}`;
}

export function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_-]/g, "");
}

const RESERVED_HANDLES = new Set([
  "app",
  "auth",
  "admin",
  "api",
  "about",
  "privacy",
  "terms",
  "anonymity",
  "recover",
  "onboarding",
  "pricing",
  "settings",
  "inbox",
  "links",
  "org",
  "t",
]);

export function isValidHandle(handle: string): boolean {
  if (RESERVED_HANDLES.has(handle)) return false;
  return /^[a-z0-9][a-z0-9_-]{2,29}$/.test(handle);
}

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,39}$/.test(slug);
}

export function normalizeRecoveryCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function formatIdentityLabel(
  mode: IdentityMode,
  alias: string,
  displayName?: string | null,
): string {
  const trimmed = displayName?.trim() ?? "";
  if (mode === "named" && trimmed) return `${trimmed} (self-declared)`;
  if (mode === "pseudonym" && trimmed) return `${trimmed} (chosen name)`;
  return alias;
}

export function validateIdentityChoice(params: {
  mode: IdentityMode;
  displayName?: string | undefined;
  allowedIdentities: string[];
  access: string;
}): { ok: true; cleanName: string | null } | { ok: false; error: string } {
  const { mode, displayName, allowedIdentities, access } = params;
  if (access === "named_only" && mode === "anonymous") {
    return { ok: false, error: "This link requires a chosen name or real name." };
  }
  if (!allowedIdentities.includes(mode)) {
    return { ok: false, error: "This identity option is not enabled on this link." };
  }
  const cleanName = displayName?.trim() ?? "";
  if ((mode === "pseudonym" || mode === "named") && cleanName.length < 2) {
    return {
      ok: false,
      error:
        mode === "named"
          ? "Please enter your name (at least 2 characters)."
          : "Please enter a chosen name (at least 2 characters).",
    };
  }
  if (cleanName.length > 60) {
    return { ok: false, error: "Name must be 60 characters or fewer." };
  }
  return { ok: true, cleanName: mode === "anonymous" ? null : cleanName };
}

const SELF_HARM_PATTERNS = [
  /\b(kill myself|end my life|suicide|suicidal|want to die|self[- ]?harm|hurt myself)\b/i,
];

const SEVERE_TOXICITY_PATTERNS = [/\b(i will kill you|doxx you|swat you|bomb threat)\b/i];

export function containsSelfHarmSignal(body: string): boolean {
  return SELF_HARM_PATTERNS.some((re) => re.test(body));
}

export function evaluateMessageModeration(
  body: string,
  keywordFilters: string[],
): {
  state: "visible" | "pending_review" | "hidden";
  matchedKeyword: string | null;
  score: number;
} {
  if (SEVERE_TOXICITY_PATTERNS.some((re) => re.test(body))) {
    return { state: "hidden", matchedKeyword: "severe_threat", score: 0.96 };
  }

  const lower = body.toLowerCase();
  for (const rawWord of keywordFilters) {
    const word = rawWord.trim().toLowerCase();
    if (word.length >= 2 && lower.includes(word)) {
      return { state: "pending_review", matchedKeyword: word, score: 0.68 };
    }
  }
  return { state: "visible", matchedKeyword: null, score: 0.04 };
}

export function suggestCategoryByKeywords<T extends { id: string; keywords: string[] }>(
  body: string,
  categories: T[],
): string | null {
  const lower = body.toLowerCase();
  for (const cat of categories) {
    for (const kw of cat.keywords) {
      const clean = kw.trim().toLowerCase();
      if (clean.length >= 2 && lower.includes(clean)) {
        return cat.id;
      }
    }
  }
  return null;
}

export function matchEscalationRules<
  T extends {
    id: string;
    name: string;
    active: boolean;
    keywords: string[];
    notify_emails: string[];
  },
>(body: string, rules: T[]): T[] {
  const lower = body.toLowerCase();
  return rules.filter((rule) => {
    if (!rule.active) return false;
    return rule.keywords.some((kw) => {
      const clean = kw.trim().toLowerCase();
      return clean.length >= 2 && lower.includes(clean);
    });
  });
}

export function parseKeywordInput(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,\n]+/)
        .map((w) => w.trim().toLowerCase())
        .filter((w) => w.length >= 2 && w.length <= 40),
    ),
  ).slice(0, 50);
}

export function validateStructuredFormAnswers(
  fields: StructuredFormField[],
  answers: StructuredFormAnswers | undefined | null,
): { ok: true; sanitized: StructuredFormAnswers } | { ok: false; error: string } {
  const sanitized: StructuredFormAnswers = {};
  const input = answers ?? {};

  for (const field of fields) {
    const raw = input[field.id];
    if (raw === undefined || raw === null || String(raw).trim() === "") {
      if (field.required) {
        return { ok: false, error: `Please complete "${field.label}".` };
      }
      continue;
    }

    if (field.type === "rating") {
      const num = Number(raw);
      if (!Number.isInteger(num) || num < 1 || num > 5) {
        return { ok: false, error: `"${field.label}" must be a rating from 1 to 5.` };
      }
      sanitized[field.id] = num;
    } else if (field.type === "choice") {
      const str = String(raw).trim();
      if (field.options && field.options.length > 0 && !field.options.includes(str)) {
        return { ok: false, error: `Invalid selection for "${field.label}".` };
      }
      sanitized[field.id] = str;
    } else {
      sanitized[field.id] = String(raw).trim().slice(0, 500);
    }
  }

  return { ok: true, sanitized };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxChars);
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function buildReplyShareCardSvg(params: {
  ownerName: string;
  handle: string;
  senderLabel: string;
  questionBody: string;
  replyBody?: string | undefined;
  brandColor?: string | undefined;
  watermarked?: boolean | undefined;
}): string {
  const accent = params.brandColor || "#00C7B7";
  const qLines = wrapLines(params.questionBody, 44, 5);
  const rLines = params.replyBody ? wrapLines(params.replyBody, 44, 5) : [];
  const height = rLines.length > 0 ? 680 : 480;

  const qSvg = qLines
    .map(
      (line, idx) =>
        `<text x="72" y="${182 + idx * 34}" fill="#F5F8F7" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="24" font-weight="600">${escapeXml(line)}</text>`,
    )
    .join("");

  const replyStartY = 205 + qLines.length * 34 + 54;
  const rSvg =
    rLines.length > 0
      ? `
    <rect x="48" y="${replyStartY - 46}" width="984" height="${rLines.length * 32 + 82}" rx="24" fill="#102329" stroke="${escapeXml(accent)}" stroke-opacity="0.45" stroke-width="2"/>
    <text x="76" y="${replyStartY - 12}" fill="${escapeXml(accent)}" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="16" font-weight="700">${escapeXml(params.ownerName)} (@${escapeXml(params.handle)}) replied</text>
    ${rLines
      .map(
        (line, idx) =>
          `<text x="76" y="${replyStartY + 24 + idx * 32}" fill="#E5F0EE" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="22" font-weight="500">${escapeXml(line)}</text>`,
      )
      .join("")}
  `
      : "";

  const footerText = params.watermarked
    ? `mitellio.com/@${params.handle}  •  Tellio — Your voice, your terms.`
    : `@${params.handle} on Tellio`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${height}" viewBox="0 0 1080 ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1080" y2="${height}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#071114"/>
      <stop offset="100%" stop-color="#0C1E24"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="${height}" rx="36" fill="url(#bg)"/>
  <circle cx="960" cy="90" r="180" fill="${escapeXml(accent)}" fill-opacity="0.1"/>
  <rect x="48" y="110" width="984" height="${qLines.length * 34 + 98}" rx="24" fill="#0D1C21" stroke="#1E353D" stroke-width="2"/>
  <text x="72" y="146" fill="#74E3D5" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="16" font-weight="700">From ${escapeXml(params.senderLabel)}</text>
  ${qSvg}
  ${rSvg}
  <text x="56" y="${height - 38}" fill="#74E3D5" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="18" font-weight="700">${escapeXml(footerText)}</text>
</svg>`;
}
