import { isSupabaseClientConfigured, supabase } from "@/integrations/supabase/client";

export const LOCAL_SESSION_STORAGE_KEY = "tellio.local.session";

export function getPublicAppOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, "");
  }
  const envOrigin =
    (typeof import.meta !== "undefined" ? import.meta.env?.["VITE_APP_BASE_URL"] : undefined) ||
    (typeof process !== "undefined"
      ? process.env["APP_BASE_URL"] ||
        (process.env["VERCEL_PROJECT_PRODUCTION_URL"]
          ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
          : undefined)
      : undefined);
  return (envOrigin || "http://localhost:3000").replace(/\/+$/, "");
}

export function getPublicAppHost(): string {
  return getPublicAppOrigin().replace(/^https?:\/\//, "");
}

export function saveLocalSessionToken(token: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota errors
  }
}

export function hasAuthCallbackParamsInUrl(): boolean {
  if (typeof window === "undefined") return false;
  const hash = window.location.hash;
  const search = window.location.search;
  return (
    hash.includes("access_token=") ||
    hash.includes("refresh_token=") ||
    hash.includes("type=recovery") ||
    search.includes("code=") ||
    search.includes("token_hash=")
  );
}

export function extractAuthCallbackErrorFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.search.slice(1);
  if (!raw.includes("error")) return null;
  const params = new URLSearchParams(raw);
  return params.get("error_description") || params.get("error");
}

export async function waitForPendingSupabaseUrlAuth(timeoutMs = 3500): Promise<void> {
  if (typeof window === "undefined" || !isSupabaseClientConfigured()) return;
  if (!hasAuthCallbackParamsInUrl()) return;

  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        sub.subscription.unsubscribe();
        clearTimeout(timer);
        resolve();
      };

      const timer = setTimeout(finish, timeoutMs);
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session) finish();
      });
    });
  } catch {
    // Allow caller to proceed cleanly if URL token exchange fails
  }
}

export async function clearAllClientSessions(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LOCAL_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  if (isSupabaseClientConfigured()) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore network errors once local storage is cleared
    }
  }
}

export async function downloadSvgAsPng(svgMarkup: string, filename: string) {
  if (typeof window === "undefined") return;
  const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to render card image"));
      img.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 1080;
    canvas.height = img.naturalHeight || 680;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    ctx.drawImage(img, 0, 0);

    const pngUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = filename.endsWith(".png") ? filename : `${filename}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime = "text/csv;charset=utf-8",
) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
