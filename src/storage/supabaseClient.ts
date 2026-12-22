import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null | undefined;

export function isSupabaseConfigured(): boolean {
  if (import.meta.env.MODE === 'test') {
    return false;
  }
  const url = import.meta.env.VITE_SUPABASE_URL;
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return (
    typeof url === 'string' &&
    url.trim().length > 0 &&
    typeof publishableKey === 'string' &&
    publishableKey.trim().length > 0
  );
}

export const SUPABASE_AUTH_OPTIONS = {
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
  flowType: 'pkce',
} as const;

/**
 * Returns a singleton browser Supabase client configured exclusively with public client keys
 * (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`), or null when unconfigured.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }
  if (!isSupabaseConfigured()) {
    cachedClient = null;
    return null;
  }
  cachedClient = createClient(
    import.meta.env.VITE_SUPABASE_URL.trim(),
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY.trim(),
    {
      auth: { ...SUPABASE_AUTH_OPTIONS },
    }
  );
  return cachedClient;
}
