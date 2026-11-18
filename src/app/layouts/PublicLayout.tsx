import { FlaskConical, MapPin } from 'lucide-react';
import { Link, Outlet } from 'react-router';

export function PublicLayout() {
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

          <p className="flex items-center gap-1.5 text-sm text-ink-600">
            <MapPin className="size-4 text-brand-700" aria-hidden="true" />
            <span>Indore, Madhya Pradesh</span>
          </p>
        </div>
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-ink-200 bg-surface">
        <div className="container-page flex flex-col gap-2 py-8 text-xs leading-relaxed text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} LabScout. Diagnostic tests are performed by partner
            laboratories.
          </p>
          <p>LabScout does not provide medical advice or interpret reports.</p>
        </div>
      </footer>
    </div>
  );
}
