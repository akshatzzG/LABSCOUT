import type { Session } from '@supabase/supabase-js';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

import { AuthContext, type AuthStatus } from './auth-context';

/**
 * Subscribes to the Supabase session and exposes it through context.
 *
 * `onAuthStateChange` is the source of truth after the initial read: it fires for
 * sign-in, sign-out, token refresh and password recovery. Cleanup unsubscribes so
 * React StrictMode's double-mount cannot leak listeners.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    let isActive = true;
    // If an auth event lands before the initial read resolves, the event is
    // newer than the snapshot and must win.
    let eventSeen = false;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isActive || eventSeen) return;
        setSession(data.session);
        setStatus(data.session ? 'authenticated' : 'anonymous');
      })
      .catch(() => {
        // A failed session read must degrade to "signed out", never to a spinner
        // that never resolves.
        if (isActive && !eventSeen) setStatus('anonymous');
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      eventSeen = true;
      setSession(nextSession);
      setStatus(nextSession ? 'authenticated' : 'anonymous');
    });

    return () => {
      isActive = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => ({ status, session }), [status, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
