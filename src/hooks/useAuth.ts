import { useCallback, useEffect, useState } from 'react';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { err, ok, type Result } from '../domain/habits';
import { getSupabaseClient } from '../storage/supabaseClient';

export type AuthStatus = 'unconfigured' | 'loading' | 'signed-out' | 'signed-in';

export interface AuthState {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  error: string | null;
  signInWithGoogle: () => Promise<Result<void>>;
  signOut: () => Promise<Result<void>>;
}

export function useAuth(clientOverride?: SupabaseClient | null): AuthState {
  const client = clientOverride === undefined ? getSupabaseClient() : clientOverride;
  const [session, setSession] = useState<Session | null>(null);
  const [resolvedStatus, setResolvedStatus] = useState<Exclude<AuthStatus, 'unconfigured'>>(
    () => 'loading'
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) {
      return;
    }

    let active = true;

    client.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError(sessionError.message);
          setResolvedStatus('signed-out');
          return;
        }
        setSession(data.session ?? null);
        setResolvedStatus(data.session ? 'signed-in' : 'signed-out');
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Unable to check authentication session.');
        setResolvedStatus('signed-out');
      });

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setResolvedStatus(nextSession ? 'signed-in' : 'signed-out');
      setError(null);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [client]);

  const status: AuthStatus = client ? resolvedStatus : 'unconfigured';

  const signInWithGoogle = useCallback(async (): Promise<Result<void>> => {
    if (!client) return err('Cloud authentication is not configured.');
    setError(null);
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error: authError } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: redirectTo ? { redirectTo } : undefined,
    });
    if (authError) {
      setError(authError.message);
      return err(authError.message);
    }
    return ok(undefined);
  }, [client]);

  const signOut = useCallback(async (): Promise<Result<void>> => {
    if (!client) return ok(undefined);
    setError(null);
    const { error: authError } = await client.auth.signOut();
    if (authError) {
      setError(authError.message);
      return err(authError.message);
    }
    return ok(undefined);
  }, [client]);

  return {
    status,
    session,
    user: session?.user ?? null,
    error,
    signInWithGoogle,
    signOut,
  };
}
