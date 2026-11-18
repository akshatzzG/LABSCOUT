import { createBrowserRouter } from 'react-router';
import type { RouteObject } from 'react-router';

import { RequireAuth } from '@/app/guards/RequireAuth';
import { AuthCallbackPage } from '@/features/auth/pages/AuthCallbackPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { SignInPage } from '@/features/auth/pages/SignInPage';
import { SignUpPage } from '@/features/auth/pages/SignUpPage';
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage';
import { HomePage } from '@/features/home/HomePage';
import { PrivacyPage } from '@/features/legal/PrivacyPage';

import { NotFound } from './error/NotFound';
import { RouteError } from './error/RouteError';
import { AppLoading } from './layouts/AppLoading';
import { PublicLayout } from './layouts/PublicLayout';

/**
 * Dev-only tooling. Excluded from production builds so internal demo surfaces
 * are never reachable on the public domain.
 */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: 'design-system',
        lazy: async () => {
          const { DesignSystemPage } = await import('@/features/design-system/DesignSystemPage');
          return { Component: DesignSystemPage };
        },
      },
    ]
  : [];

const routes: RouteObject[] = [
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <RouteError />,
    HydrateFallback: AppLoading,
    children: [
      { index: true, element: <HomePage /> },

      // Auth screens. Public by design: a signed-in visitor is redirected away
      // by each page rather than by the router, so the reason can be explained.
      { path: 'signin', element: <SignInPage /> },
      { path: 'signup', element: <SignUpPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'auth/callback', element: <AuthCallbackPage /> },

      { path: 'privacy', element: <PrivacyPage /> },

      {
        element: <RequireAuth />,
        children: [
          {
            path: 'account',
            lazy: async () => {
              const { AccountPage } = await import('@/features/auth/pages/AccountPage');
              return { Component: AccountPage };
            },
          },
        ],
      },

      ...devRoutes,
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
