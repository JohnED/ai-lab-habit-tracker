import { describe, expect, it } from 'vitest';
import { SUPABASE_AUTH_OPTIONS, getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

describe('supabaseClient', () => {
  it('enforces PKCE OAuth flow and standard session persistence options', () => {
    expect(SUPABASE_AUTH_OPTIONS).toEqual({
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    });
  });

  it('returns unconfigured/null in test mode without creating a live client', () => {
    expect(isSupabaseConfigured()).toBe(false);
    expect(getSupabaseClient()).toBeNull();
  });
});
