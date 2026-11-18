import { Navigate, Outlet, useLocation } from 'react-router';

import { AppLoading } from '@/app/layouts/AppLoading';
import { Forbidden } from '@/app/error/Forbidden';
import { useIdentity } from '@/features/auth/hooks/useIdentity';
import { useAuth } from '@/features/auth/useAuth';
import type { AppRole } from '@/shared/types/database';

/**
 * Role-gated subtree.
 *
 * Roles here are a navigation affordance, not a security boundary: the
 * laboratory and admin routes still authorise every read and write in Postgres.
 * A patient who forges `lab_owner` in the client gets a rendered page and zero
 * rows.
 */
export function RequireRole({ roles }: { roles: AppRole[] }) {
  const { status } = useAuth();
  const { roles: heldRoles, isLoading } = useIdentity();
  const location = useLocation();

  if (status === 'loading' || (status === 'authenticated' && isLoading)) {
    return <AppLoading />;
  }

  if (status === 'anonymous') {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }

  const allowed = roles.some((role) => heldRoles.includes(role));
  if (!allowed) return <Forbidden />;

  return <Outlet />;
}
