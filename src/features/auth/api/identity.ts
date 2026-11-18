import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { AppRole, Profile } from '@/shared/types/database';

export type Identity = {
  profile: Profile;
  roles: AppRole[];
};

/**
 * Reads the signed-in user's profile and roles.
 *
 * Both queries are authorised by RLS alone: a patient sees exactly one profile
 * (theirs) and their own role rows. The explicit `single()` failure is mapped to
 * NOT_FOUND rather than leaking a PostgREST detail string.
 */
export async function fetchIdentity(): Promise<Identity> {
  const [profileResult, rolesResult] = await Promise.all([
    supabase.from('profiles').select('*').single(),
    supabase.from('user_roles').select('role'),
  ]);

  if (profileResult.error) throw toAppError(profileResult.error);
  if (rolesResult.error) throw toAppError(rolesResult.error);
  if (!profileResult.data) throw toAppError({ code: 'PGRST116' });

  return {
    profile: profileResult.data,
    roles: rolesResult.data.map((row) => row.role),
  };
}
