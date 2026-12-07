import { createMiddleware } from "@tanstack/react-start";
import { waitForPendingSupabaseUrlAuth } from "@/lib/tellio-client-auth";
import { isSupabaseClientConfigured, supabase } from "./client";

const LOCAL_SESSION_STORAGE_KEY = "tellio.local.session";
const REFRESH_BUFFER_MS = 60_000;

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const headers: Record<string, string> = {};

    if (typeof window !== "undefined") {
      try {
        const localToken = window.localStorage.getItem(LOCAL_SESSION_STORAGE_KEY);
        if (localToken) {
          headers["x-tellio-session"] = localToken;
        }
      } catch {
        // Ignore storage restrictions
      }

      if (isSupabaseClientConfigured()) {
        try {
          await waitForPendingSupabaseUrlAuth();
          const { data } = await supabase.auth.getSession();
          let session = data.session;

          if (
            session?.expires_at &&
            session.refresh_token &&
            session.expires_at * 1000 <= Date.now() + REFRESH_BUFFER_MS
          ) {
            const { data: refreshed } = await supabase.auth.refreshSession();
            if (refreshed.session) {
              session = refreshed.session;
            }
          }

          if (session?.access_token) {
            headers["Authorization"] = `Bearer ${session.access_token}`;
          }
        } catch {
          // Proceed without bearer header when offline or unauthenticated
        }
      }
    }

    return next({ headers });
  },
);
