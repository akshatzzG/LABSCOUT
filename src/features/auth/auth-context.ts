import type { Session } from '@supabase/supabase-js';
import { createContext } from 'react';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export type AuthContextValue = {
  status: AuthStatus;
  session: Session | null;
};

/**
 * Session state only. Profile and roles are server data and are fetched with
 * TanStack Query (`useIdentity`) so they can cache, invalidate and refetch
 * independently of the auth lifecycle.
 */
export const AuthContext = createContext<AuthContextValue | null>(null);
