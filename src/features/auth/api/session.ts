import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/**
 * Completes a PKCE email link.
 *
 * `detectSessionInUrl` is disabled on the client so every link passes through a
 * route we control: that is what lets `/reset-password` prove the session came
 * from a recovery email instead of from someone simply being signed in.
 *
 * React StrictMode runs effects twice in development, and a code is single-use,
 * so concurrent attempts for the same code share one promise.
 */
const inFlight = new Map<string, Promise<void>>();

export function exchangeCodeForSession(code: string): Promise<void> {
  const existing = inFlight.get(code);
  if (existing) return existing;

  const attempt = (async () => {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw toAppError(error);
  })();

  inFlight.set(code, attempt);
  attempt.catch(() => inFlight.delete(code));

  return attempt;
}
