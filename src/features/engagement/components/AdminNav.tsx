import { AlertTriangle } from 'lucide-react';
import { Link, NavLink } from 'react-router';

import { useMfaStatus } from '../hooks';

const LINK =
  'inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900';
const ACTIVE = 'bg-brand-50 text-brand-800 hover:bg-brand-50';

/** Navigation only; every admin read and write is authorised in Postgres. */
export function AdminNav() {
  const mfa = useMfaStatus();

  return (
    <div className="border-b border-ink-200 bg-surface">
      <div className="container-page flex flex-col gap-3 py-4">
        <nav aria-label="Administration" className="flex flex-wrap gap-1">
          {[
            { to: '/admin', label: 'Overview', end: true },
            { to: '/admin/verifications', label: 'Verifications', end: false },
            { to: '/admin/labs', label: 'Laboratories', end: false },
            { to: '/admin/catalog', label: 'Catalogue', end: false },
            { to: '/admin/complaints', label: 'Complaints', end: false },
            { to: '/admin/reviews', label: 'Reviews', end: false },
            { to: '/admin/security', label: 'Security', end: false },
          ].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? `${LINK} ${ACTIVE}` : LINK)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {mfa.data?.needsChallenge ? (
          <Link
            to="/admin/security"
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs font-medium text-warning-800 hover:underline"
          >
            <AlertTriangle className="size-4" aria-hidden="true" />
            Admin writes are locked until you verify a second factor.
          </Link>
        ) : null}
      </div>
    </div>
  );
}
