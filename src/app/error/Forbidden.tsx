import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';

import { EmptyState } from '@/components/ui';

/**
 * 403 surface. It never says whether the resource exists, only that this
 * account may not see it — the same rule as the RLS policies behind it.
 */
export function Forbidden() {
  return (
    <div className="container-page py-20">
      <EmptyState
        icon={ShieldAlert}
        headingLevel={1}
        title="You do not have access to this page"
        description="Your account is signed in, but it is not authorised for this area. If you expected access, ask the laboratory or platform administrator who manages your account."
        action={
          <Link
            to="/"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Back to LabScout home
          </Link>
        }
      />
    </div>
  );
}
