import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUPABASE_AUTH_OPTIONS, getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

describe('supabaseClient', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.doUnmock('@supabase/supabase-js');
  });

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
    // Second call hits the cached null branch
    expect(getSupabaseClient()).toBeNull();
  });

  it('returns false/null in non-test mode when env vars are missing or blank', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_SUPABASE_URL', '   ');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    vi.resetModules();

    const mod = await import('./supabaseClient');
    expect(mod.isSupabaseConfigured()).toBe(false);
    expect(mod.getSupabaseClient()).toBeNull();
  });

  it('creates and caches a singleton Supabase client with trimmed keys and PKCE options when configured', async () => {
    const fakeClient = { auth: {} };
    const createClientMock = vi.fn(() => fakeClient);
    vi.doMock('@supabase/supabase-js', () => ({
      createClient: createClientMock,
    }));
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('VITE_SUPABASE_URL', '  https://example.supabase.co  ');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '  sb_publishable_key  ');
    vi.resetModules();

    const mod = await import('./supabaseClient');
    expect(mod.isSupabaseConfigured()).toBe(true);

    const first = mod.getSupabaseClient();
    const second = mod.getSupabaseClient();
    expect(first).toBe(fakeClient);
    expect(second).toBe(fakeClient);
    expect(createClientMock).toHaveBeenCalledTimes(1);
    expect(createClientMock).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'sb_publishable_key',
      { auth: { ...mod.SUPABASE_AUTH_OPTIONS } }
    );
  });
});
