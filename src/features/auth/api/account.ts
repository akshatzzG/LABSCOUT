import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import {
  CONSENT_VERSION,
  type ProfileValues,
  type SignInValues,
  type SignUpValues,
} from '../schemas';

const callbackUrl = (path: string) => `${window.location.origin}${path}`;

export type SignUpResult = {
  /**
   * True whenever GoTrue did not hand back a session — normally because email
   * confirmation is required. The UI shows the same "check your email" screen
   * whether the address was new or already registered (SECURITY.md §2).
   */
  needsEmailConfirmation: boolean;
};

export async function signUp(values: SignUpValues): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email: values.email,
    password: values.password,
    options: {
      emailRedirectTo: callbackUrl('/auth/callback'),
      data: {
        full_name: values.fullName,
        phone: values.phone ?? null,
        account_type: values.accountType,
        consent_version: CONSENT_VERSION,
      },
    },
  });

  if (error) throw toAppError(error);

  return { needsEmailConfirmation: data.session === null };
}

export async function signIn(values: SignInValues): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: values.email,
    password: values.password,
  });

  if (error) throw toAppError(error);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw toAppError(error);
}

/** Always resolves for an unknown address: the response must not enumerate users. */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: callbackUrl('/reset-password'),
  });

  if (error) throw toAppError(error);
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toAppError(error);
}

export async function resendVerificationEmail(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: callbackUrl('/auth/callback') },
  });

  if (error) throw toAppError(error);
}

/**
 * Updates the caller's own profile. `email`, `consent_version` and `deleted_at`
 * are not in the payload because they are not client-writable columns: the
 * database rejects them even if this function is tampered with.
 */
export async function updateProfile(userId: string, values: ProfileValues): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: values.fullName,
      phone: values.phone ?? null,
      preferred_city: values.city ?? null,
    })
    .eq('id', userId);

  if (error) throw toAppError(error);
}

/**
 * Irreversible. The RPC anonymises the profile and revokes every session, so
 * the local session is cleared without a server round trip.
 */
export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw toAppError(error);

  await supabase.auth.signOut({ scope: 'local' });
}

/**
 * Proves password knowledge before erasure. A fresh sign-in gives the new
 * session a `created_at` that the RPC checks; a stolen refresh token cannot
 * produce one. The RPC is still the only authority — this call is how the UI
 * satisfies its database-side reauthentication gate.
 */
export async function reauthenticateAndDelete(email: string, password: string): Promise<void> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw toAppError(error);
  // A factor challenge (or any other flow without a new session) must not fall
  // through to the stale token: the RPC would reject it anyway, but the failure
  // should be immediate and clearly named.
  if (!data.session) throw new AppError('REAUTH_REQUIRED');

  await deleteAccount();
}
