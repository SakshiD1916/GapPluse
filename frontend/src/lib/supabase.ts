import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

export const hasSupabaseConfig = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null = hasSupabaseConfig
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Retrieve a valid Supabase session access token (never the publishable key).
 * Refreshes the session automatically if it is expired or within 60s of expiry.
 */
export async function getValidAccessToken(forceRefresh = false): Promise<string | null> {
  if (typeof window === "undefined") return null;

  if (supabase) {
    try {
      if (forceRefresh) {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.session?.access_token) {
          return data.session.access_token;
        }
        return null;
      }

      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        // Fallback only for explicit local dev tokens ("dev:...") — never publishable keys
        const devToken = window.localStorage.getItem("gappulse_token");
        if (devToken && devToken.startsWith("dev:")) {
          return devToken;
        }
        return null;
      }

      const session = data.session;
      const nowSeconds = Math.floor(Date.now() / 1000);
      const expiresAt = session.expires_at ?? 0;
      if (expiresAt > 0 && expiresAt - nowSeconds < 60) {
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError && refreshed.session?.access_token) {
          return refreshed.session.access_token;
        }
        return null;
      }

      if (
        session.access_token.startsWith("sb_publishable_") ||
        session.access_token.startsWith("sb_secret_")
      ) {
        return null;
      }
      return session.access_token;
    } catch {
      return null;
    }
  }

  // When Supabase is not configured, only explicit local dev tokens are supported
  const stored = window.localStorage.getItem("gappulse_token");
  if (stored && stored.startsWith("dev:")) {
    return stored;
  }
  return null;
}
