import { Link } from 'react-router';

import { EmptyState } from '@/components/ui';

export function NotFound() {
  return (
    <div className="container-page py-20">
      <EmptyState
        headingLevel={1}
        title="Page not found"
        description="The page you were looking for does not exist, or it is not available yet."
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
