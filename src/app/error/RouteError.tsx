import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

import { EmptyState } from '@/components/ui';

/**
 * Router-level error boundary. Shows a safe message to the user and logs the
 * real error for the developer; production reporting is wired in M9.
 */
export function RouteError() {
  const error = useRouteError();

  if (import.meta.env.DEV) {
    console.error(error);
  }

  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <div className="container-page py-20">
      <EmptyState
        headingLevel={1}
        title={isNotFound ? 'Page not found' : 'This page could not be displayed'}
        description={
          isNotFound
            ? 'The page you were looking for does not exist.'
            : 'An unexpected error occurred. Reloading the page usually helps.'
        }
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
