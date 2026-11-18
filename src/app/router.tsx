import { createBrowserRouter } from 'react-router';
import type { RouteObject } from 'react-router';

import { HomePage } from '@/features/home/HomePage';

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
      ...devRoutes,
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
