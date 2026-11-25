import { createBrowserRouter } from 'react-router';
import type { RouteObject } from 'react-router';

import { RequireAuth } from '@/app/guards/RequireAuth';
import { RequireRole } from '@/app/guards/RequireRole';
import { AuthCallbackPage } from '@/features/auth/pages/AuthCallbackPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { SignInPage } from '@/features/auth/pages/SignInPage';
import { SignUpPage } from '@/features/auth/pages/SignUpPage';
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage';
import { AdminShell } from '@/features/engagement/components/AdminShell';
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

      // Static trust pages. Kept lazy so the landing page bundle stays small.
      {
        path: 'how-it-works',
        lazy: async () => {
          const { HowItWorksPage } = await import('@/features/legal/HowItWorksPage');
          return { Component: HowItWorksPage };
        },
      },
      {
        path: 'about',
        lazy: async () => {
          const { AboutPage } = await import('@/features/legal/AboutPage');
          return { Component: AboutPage };
        },
      },
      {
        path: 'contact',
        lazy: async () => {
          const { ContactPage } = await import('@/features/legal/ContactPage');
          return { Component: ContactPage };
        },
      },
      {
        path: 'terms',
        lazy: async () => {
          const { TermsPage } = await import('@/features/legal/TermsPage');
          return { Component: TermsPage };
        },
      },

      // Public discovery. Only verified, non-archived laboratories are visible
      // to an anonymous session, and that rule lives in RLS rather than here.
      {
        path: 'search',
        lazy: async () => {
          const { SearchPage } = await import('@/features/discovery/pages/SearchPage');
          return { Component: SearchPage };
        },
      },
      {
        path: 'tests',
        lazy: async () => {
          const { TestsPage } = await import('@/features/discovery/pages/TestsPage');
          return { Component: TestsPage };
        },
      },
      {
        path: 'tests/:slug',
        lazy: async () => {
          const { TestDetailPage } = await import('@/features/discovery/pages/TestDetailPage');
          return { Component: TestDetailPage };
        },
      },
      {
        path: 'laboratories',
        lazy: async () => {
          const { LaboratoriesPage } = await import('@/features/labs/pages/LaboratoriesPage');
          return { Component: LaboratoriesPage };
        },
      },
      {
        path: 'laboratories/:slug',
        lazy: async () => {
          const { LaboratoryProfilePage } =
            await import('@/features/labs/pages/LaboratoryProfilePage');
          return { Component: LaboratoryProfilePage };
        },
      },

      {
        element: <RequireAuth />,
        children: [
          {
            path: 'book/:labId',
            lazy: async () => {
              const { BookTestPage } = await import('@/features/bookings/pages/BookTestPage');
              return { Component: BookTestPage };
            },
          },
          {
            path: 'bookings',
            lazy: async () => {
              const { MyBookingsPage } = await import('@/features/bookings/pages/MyBookingsPage');
              return { Component: MyBookingsPage };
            },
          },
          {
            path: 'bookings/:bookingId',
            lazy: async () => {
              const { BookingDetailPage } =
                await import('@/features/bookings/pages/BookingDetailPage');
              return { Component: BookingDetailPage };
            },
          },
          {
            path: 'dashboard',
            lazy: async () => {
              const { DashboardPage } = await import('@/features/engagement/pages/DashboardPage');
              return { Component: DashboardPage };
            },
          },
          {
            path: 'notifications',
            lazy: async () => {
              const { NotificationsPage } =
                await import('@/features/engagement/pages/NotificationsPage');
              return { Component: NotificationsPage };
            },
          },
          {
            path: 'complaints',
            lazy: async () => {
              const { ComplaintsPage } = await import('@/features/engagement/pages/ComplaintsPage');
              return { Component: ComplaintsPage };
            },
          },
          {
            path: 'account',
            lazy: async () => {
              const { AccountPage } = await import('@/features/auth/pages/AccountPage');
              return { Component: AccountPage };
            },
          },
          {
            path: 'lab',
            lazy: async () => {
              const { LabDashboardPage } = await import('@/features/labs/pages/LabDashboardPage');
              return { Component: LabDashboardPage };
            },
          },
          {
            path: 'lab/new',
            lazy: async () => {
              const { NewLaboratoryPage } = await import('@/features/labs/pages/NewLaboratoryPage');
              return { Component: NewLaboratoryPage };
            },
          },
          {
            path: 'lab/:labId',
            lazy: async () => {
              const { LabConsoleLayout } = await import('@/app/layouts/LabConsoleLayout');
              return { Component: LabConsoleLayout };
            },
            children: [
              {
                index: true,
                lazy: async () => {
                  const { LabOverviewPage } = await import('@/features/labs/pages/LabOverviewPage');
                  return { Component: LabOverviewPage };
                },
              },
              {
                path: 'analytics',
                lazy: async () => {
                  const { LabAnalyticsPage } =
                    await import('@/features/engagement/pages/LabAnalyticsPage');
                  return { Component: LabAnalyticsPage };
                },
              },
              {
                path: 'profile',
                lazy: async () => {
                  const { LabProfilePage } = await import('@/features/labs/pages/LabProfilePage');
                  return { Component: LabProfilePage };
                },
              },
              {
                path: 'operations',
                lazy: async () => {
                  const { LabOperationsPage } =
                    await import('@/features/labs/pages/LabOperationsPage');
                  return { Component: LabOperationsPage };
                },
              },
              {
                path: 'tests',
                lazy: async () => {
                  const { LabTestsPage } = await import('@/features/catalog/pages/LabTestsPage');
                  return { Component: LabTestsPage };
                },
              },
              {
                path: 'packages',
                lazy: async () => {
                  const { LabPackagesPage } =
                    await import('@/features/catalog/pages/LabPackagesPage');
                  return { Component: LabPackagesPage };
                },
              },
              {
                path: 'bookings',
                lazy: async () => {
                  const { LabBookingsPage } =
                    await import('@/features/bookings/pages/LabBookingsPage');
                  return { Component: LabBookingsPage };
                },
              },
              {
                path: 'verification',
                lazy: async () => {
                  const { LabVerificationPage } =
                    await import('@/features/labs/pages/LabVerificationPage');
                  return { Component: LabVerificationPage };
                },
              },
              {
                path: 'reviews',
                lazy: async () => {
                  const { LabReviewsPage } =
                    await import('@/features/engagement/pages/LabReviewsPage');
                  return { Component: LabReviewsPage };
                },
              },
              {
                path: 'complaints',
                lazy: async () => {
                  const { LabComplaintsPage } =
                    await import('@/features/engagement/pages/LabComplaintsPage');
                  return { Component: LabComplaintsPage };
                },
              },
              {
                path: 'staff',
                lazy: async () => {
                  const { LabStaffPage } = await import('@/features/engagement/pages/LabStaffPage');
                  return { Component: LabStaffPage };
                },
              },
            ],
          },

          // Admin: the guard only hides the UI. Every read and write is still
          // decided by RLS and the SECURITY DEFINER RPCs.
          {
            element: <RequireRole roles={['admin']} />,
            children: [
              {
                element: <AdminShell />,
                children: [
                  {
                    path: 'admin',
                    lazy: async () => {
                      const { AdminDashboardPage } =
                        await import('@/features/engagement/pages/AdminDashboardPage');
                      return { Component: AdminDashboardPage };
                    },
                  },
                  {
                    path: 'admin/verifications',
                    lazy: async () => {
                      const { AdminVerificationsPage } =
                        await import('@/features/labs/pages/admin/AdminVerificationsPage');
                      return { Component: AdminVerificationsPage };
                    },
                  },
                  {
                    path: 'admin/verifications/:verificationId',
                    lazy: async () => {
                      const { AdminVerificationDetailPage } =
                        await import('@/features/labs/pages/admin/AdminVerificationDetailPage');
                      return { Component: AdminVerificationDetailPage };
                    },
                  },
                  {
                    path: 'admin/labs',
                    lazy: async () => {
                      const { AdminLaboratoriesPage } =
                        await import('@/features/labs/pages/admin/AdminLaboratoriesPage');
                      return { Component: AdminLaboratoriesPage };
                    },
                  },
                  {
                    path: 'admin/catalog',
                    lazy: async () => {
                      const { AdminCatalogPage } =
                        await import('@/features/catalog/pages/admin/AdminCatalogPage');
                      return { Component: AdminCatalogPage };
                    },
                  },
                  {
                    path: 'admin/complaints',
                    lazy: async () => {
                      const { AdminComplaintsPage } =
                        await import('@/features/engagement/pages/AdminComplaintsPage');
                      return { Component: AdminComplaintsPage };
                    },
                  },
                  {
                    path: 'admin/reviews',
                    lazy: async () => {
                      const { AdminReviewsPage } =
                        await import('@/features/engagement/pages/AdminReviewsPage');
                      return { Component: AdminReviewsPage };
                    },
                  },
                  {
                    path: 'admin/security',
                    lazy: async () => {
                      const { MfaPage } = await import('@/features/engagement/pages/MfaPage');
                      return { Component: MfaPage };
                    },
                  },
                ],
              },
            ],
          },
        ],
      },

      ...devRoutes,
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
