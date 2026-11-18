import { Navigate, Outlet, useLocation } from 'react-router';

import { AppLoading } from '@/app/layouts/AppLoading';
import { useAuth } from '@/features/auth/useAuth';

/**
 * Blocks a route until a session exists.
 *
 * The `next` parameter is the only way back: a guard that redirects to `/signin`
 * without it makes every deep link a dead end. The value is re-validated on the
 * way out (`safeRedirectPath`), so a hand-edited URL cannot become an open
 * redirect.
 */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <AppLoading />;

  if (status === 'anonymous') {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }

  return <Outlet />;
}
