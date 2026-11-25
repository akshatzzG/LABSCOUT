import { FlaskConical, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';

import { Button, ButtonLink, useToast } from '@/components/ui';
import { signOut } from '@/features/auth/api/account';
import { VerifyEmailBanner } from '@/features/auth/components/VerifyEmailBanner';
import { useAuth } from '@/features/auth/useAuth';

const NAV_LINK =
  'inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900';

export function PublicLayout() {
  const { status } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const previousPath = useRef(location.pathname);

  // Client-side navigation does not reset focus. Move it to the page landmark
  // so keyboard and screen-reader users start at the new page, but leave the
  // initial load alone so the skip link remains the first tab stop.
  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname;
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus();
  }, [location.pathname]);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await signOut();
      toast({ title: 'Signed out', variant: 'success' });
      void navigate('/', { replace: true });
    } catch {
      toast({ title: 'Could not sign out', description: 'Please try again.', variant: 'error' });
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-raised"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-ink-200/80 bg-surface/90 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-brand-700 text-white">
              <FlaskConical className="size-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink-900">LabScout</span>
          </Link>

          <div className="flex items-center gap-2">
            <nav aria-label="Discover" className="hidden items-center gap-1 sm:flex">
              <Link to="/tests" className={NAV_LINK}>
                Tests
              </Link>
              <Link to="/laboratories" className={NAV_LINK}>
                Laboratories
              </Link>
              <Link to="/lab" className={NAV_LINK}>
                For laboratories
              </Link>
            </nav>

            <p className="mr-2 hidden items-center gap-1.5 text-sm text-ink-600 lg:flex">
              <MapPin className="size-4 text-brand-700" aria-hidden="true" />
              <span>Indore, Madhya Pradesh</span>
            </p>

            {status === 'authenticated' ? (
              <nav aria-label="Account" className="flex items-center gap-1">
                <Link to="/dashboard" className={NAV_LINK}>
                  Dashboard
                </Link>
                <Link to="/notifications" className={NAV_LINK}>
                  Notifications
                </Link>
                <Link to="/account" className={NAV_LINK}>
                  Account
                </Link>
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={isSigningOut}
                  onClick={() => void handleSignOut()}
                >
                  Sign out
                </Button>
              </nav>
            ) : status === 'anonymous' ? (
              <nav aria-label="Account" className="flex items-center gap-1">
                <Link to="/signin" className={NAV_LINK}>
                  Sign in
                </Link>
                <ButtonLink to="/signup" size="sm">
                  Create account
                </ButtonLink>
              </nav>
            ) : (
              <div className="h-9 w-24 animate-pulse rounded-lg bg-ink-100" aria-hidden="true" />
            )}
          </div>
        </div>

        <nav
          aria-label="Discover (mobile)"
          className="container-page flex items-center gap-1 overflow-x-auto border-t border-ink-200/70 py-1.5 sm:hidden"
        >
          <Link to="/tests" className={NAV_LINK}>
            Tests
          </Link>
          <Link to="/laboratories" className={NAV_LINK}>
            Laboratories
          </Link>
          <Link to="/how-it-works" className={NAV_LINK}>
            How it works
          </Link>
          <Link to="/lab" className={NAV_LINK}>
            For laboratories
          </Link>
        </nav>
      </header>

      <VerifyEmailBanner />

      <main id="main" tabIndex={-1} className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-ink-200 bg-surface">
        <div className="container-page grid gap-6 py-8 text-xs leading-relaxed text-ink-500 sm:grid-cols-[1fr_auto] sm:items-start">
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-ink-800">LabScout</p>
            <p>
              © {new Date().getFullYear()} LabScout. Diagnostic tests are performed by partner
              laboratories.
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 sm:justify-end">
            <Link to="/tests" className="hover:text-ink-800">
              Tests
            </Link>
            <Link to="/laboratories" className="hover:text-ink-800">
              Laboratories
            </Link>
            <Link to="/how-it-works" className="hover:text-ink-800">
              How it works
            </Link>
            <Link to="/about" className="hover:text-ink-800">
              About
            </Link>
            <Link to="/contact" className="hover:text-ink-800">
              Contact
            </Link>
            <Link to="/terms" className="hover:text-ink-800">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-ink-800">
              Privacy Notice
            </Link>
          </nav>

          <p className="text-xs leading-relaxed text-ink-500 sm:col-span-2">
            LabScout is an intermediary. We do not perform tests, interpret reports, or provide
            medical advice. Payment is collected by the laboratory.
          </p>
        </div>
      </footer>
    </div>
  );
}
