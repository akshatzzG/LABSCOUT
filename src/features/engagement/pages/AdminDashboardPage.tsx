import { AlertTriangle, ClipboardList, Star } from 'lucide-react';

import { EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

import { useAdminDashboard } from '../hooks';

function Pair({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 py-2 last:border-0">
      <span className="text-sm capitalize text-ink-600">{label.replaceAll('_', ' ')}</span>
      <span className="text-sm font-semibold tabular-nums text-ink-900">{value}</span>
    </div>
  );
}

export function AdminDashboardPage() {
  const dashboard = useAdminDashboard();

  usePageMeta({
    title: 'Admin overview',
    description: 'Platform-wide operational metrics.',
    canonicalPath: '/admin',
    noindex: true,
  });

  if (dashboard.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="We could not load platform metrics"
          description="Reload to try again."
          onRetry={() => void dashboard.refetch()}
        />
      </div>
    );
  }

  const data = dashboard.data;
  const labEntries = Object.entries(data.labs_by_status);
  const bookingEntries = Object.entries(data.booking_funnel);

  return (
    <div className="container-page flex flex-col gap-5 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Platform overview</h1>
        <p className="mt-1 text-sm text-ink-600">Counts come from live database rows.</p>
      </header>

      {data.complaints_over_sla > 0 ? (
        <p className="flex items-center gap-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800">
          <AlertTriangle className="size-4" aria-hidden="true" />
          {data.complaints_over_sla} complaint{data.complaints_over_sla === 1 ? ' is' : 's are'}{' '}
          older than 24 hours and still open.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Laboratories</h2>
          {labEntries.length === 0 ? (
            <EmptyState title="No laboratories" description="Nothing has been onboarded yet." />
          ) : (
            <div className="mt-2">
              {labEntries.map(([label, value]) => (
                <Pair key={label} label={label} value={value} />
              ))}
            </div>
          )}
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Booking funnel</h2>
          {bookingEntries.length === 0 ? (
            <EmptyState title="No bookings" description="Requests appear once patients book." />
          ) : (
            <div className="mt-2">
              {bookingEntries.map(([label, value]) => (
                <Pair key={label} label={label} value={value} />
              ))}
            </div>
          )}
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
            <ClipboardList className="size-4 text-brand-700" aria-hidden="true" />
            Operations queues
          </h2>
          <div className="mt-2">
            <Pair label="Verifications waiting" value={data.verification_queue} />
            <Pair label="Open complaints" value={data.open_complaints} />
          </div>
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
            <Star className="size-4 text-brand-700" aria-hidden="true" />
            Trust &amp; safety
          </h2>
          <div className="mt-2">
            <Pair label="Reviews hidden" value={data.reviews_pending_moderation} />
            <Pair label="Complaints over SLA" value={data.complaints_over_sla} />
          </div>
        </section>
      </div>
    </div>
  );
}
