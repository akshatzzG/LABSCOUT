import { QueryClient } from '@tanstack/react-query';

import { isRetryable } from './errors';

/**
 * One QueryClient for the app.
 *
 * Access tokens live for 1 hour and Supabase refreshes them automatically, so
 * cached reads remain valid across a token rollover. Window-focus refetching is
 * disabled deliberately: clinicians and lab staff keep multiple tabs open, and
 * background refetch storms add load without improving correctness.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});
