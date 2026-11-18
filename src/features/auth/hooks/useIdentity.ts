import { useQuery } from '@tanstack/react-query';

import { fetchIdentity } from '../api/identity';
import { useAuth } from '../useAuth';

/**
 * Server data for the signed-in identity.
 *
 * Roles returned here are a UI hint only (routing, navigation, affordances).
 * Every privileged action is re-authorised in Postgres — a tampered client that
 * claims `admin` still gets zero rows and a FORBIDDEN error.
 */
export function useIdentity() {
  const { session, status } = useAuth();
  const userId = session?.user.id ?? null;

  const query = useQuery({
    queryKey: ['identity', userId],
    queryFn: fetchIdentity,
    enabled: userId !== null,
    staleTime: 5 * 60_000,
  });

  return {
    profile: query.data?.profile ?? null,
    roles: query.data?.roles ?? [],
    isLoading: status === 'loading' || (userId !== null && query.isPending),
    isError: query.isError,
    refetch: query.refetch,
  };
}
