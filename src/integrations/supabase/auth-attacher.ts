import { createMiddleware } from "@tanstack/react-start";
import { isSupabaseClientConfigured, supabase } from "./client";

const LOCAL_SESSION_STORAGE_KEY = "tellio.local.session";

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
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          if (token) {
            headers["Authorization"] = `Bearer ${token}`;
          }
        } catch {
          // Proceed without bearer header when offline or unauthenticated
        }
      }
    }

    return next({ headers });
  },
);
