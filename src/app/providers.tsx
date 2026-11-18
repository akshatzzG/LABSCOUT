import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';

import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { queryClient } from '@/lib/query-client';

import { router } from './router';

/**
 * Provider order matters:
 *   QueryClient  → AuthProvider → ToastProvider → Router
 * Router last so every route can use queries, auth and toasts.
 */
export function AppProviders() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
