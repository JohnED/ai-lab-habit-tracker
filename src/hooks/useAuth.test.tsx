import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAuth } from './useAuth';

function createMockSupabaseAuth(initialSession: Session | null) {
  let listener: ((event: string, session: Session | null) => void) | null = null;
  const signInWithOAuth = vi.fn(async () => ({ data: {}, error: null }));
  const signOut = vi.fn(async () => {
    listener?.('SIGNED_OUT', null);
    return { error: null };
  });

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: initialSession }, error: null })),
      onAuthStateChange: vi.fn((cb: (event: string, session: Session | null) => void) => {
        listener = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
      signInWithOAuth,
      signOut,
    },
  } as unknown as SupabaseClient;

  return { client, signInWithOAuth, signOut };
}

describe('useAuth', () => {
  it('stays unconfigured when no Supabase client is provided', () => {
    const { result } = renderHook(() => useAuth(null));
    expect(result.current.status).toBe('unconfigured');
    expect(result.current.user).toBeNull();
  });

  it('starts signed-out and triggers Google OAuth sign-in', async () => {
    const { client, signInWithOAuth } = createMockSupabaseAuth(null);
    const { result } = renderHook(() => useAuth(client));

    await waitFor(() => {
      expect(result.current.status).toBe('signed-out');
    });

    await act(async () => {
      const res = await result.current.signInWithGoogle();
      expect(res.ok).toBe(true);
    });

    expect(signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }));
  });

  it('restores active session and signs out cleanly', async () => {
    const session = {
      user: { id: 'user-1', email: 'owner@example.com' },
    } as unknown as Session;
    const { client, signOut } = createMockSupabaseAuth(session);
    const { result } = renderHook(() => useAuth(client));

    await waitFor(() => {
      expect(result.current.status).toBe('signed-in');
    });
    expect(result.current.user?.email).toBe('owner@example.com');

    await act(async () => {
      const res = await result.current.signOut();
      expect(res.ok).toBe(true);
    });

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('signed-out');
  });

  it('surfaces errors from getSession, signInWithGoogle, and signOut cleanly', async () => {
    const client = {
      auth: {
        getSession: vi.fn(async () => ({
          data: { session: null },
          error: { message: 'session expired' },
        })),
        onAuthStateChange: vi.fn(() => ({
          data: { subscription: { unsubscribe: vi.fn() } },
        })),
        signInWithOAuth: vi.fn(async () => ({ data: {}, error: { message: 'oauth blocked' } })),
        signOut: vi.fn(async () => ({ error: { message: 'signout failed' } })),
      },
    } as unknown as SupabaseClient;

    const { result } = renderHook(() => useAuth(client));
    await waitFor(() => {
      expect(result.current.status).toBe('signed-out');
    });
    expect(result.current.error).toBe('session expired');

    await act(async () => {
      const signInRes = await result.current.signInWithGoogle();
      expect(signInRes).toEqual({ ok: false, error: 'oauth blocked' });
    });
    expect(result.current.error).toBe('oauth blocked');

    await act(async () => {
      const signOutRes = await result.current.signOut();
      expect(signOutRes).toEqual({ ok: false, error: 'signout failed' });
    });
    expect(result.current.error).toBe('signout failed');
  });
});
