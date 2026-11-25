import { useLabConsole } from '@/app/layouts/useLabConsole';
import { ErrorState, Skeleton } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { VolumeChart } from '../components/VolumeChart';
import { useLabDashboard } from '../hooks';

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-ink-200 bg-canvas p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-500">{hint}</p> : null}
    </div>
  );
}

export function LabAnalyticsPage() {
  const { laboratory } = useLabConsole();
  const dashboard = useLabDashboard(laboratory.id);

  usePageMeta({
    title: `Analytics · ${laboratory.name}`,
    description: 'Live booking and catalogue metrics for this laboratory.',
    canonicalPath: `/lab/${laboratory.id}/analytics`,
    noindex: true,
  });

  if (dashboard.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-8">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="container-page max-w-2xl py-12">
        <ErrorState
          title="We could not load analytics"
          description="This can happen if your membership changed. Reload to try again."
          onRetry={() => void dashboard.refetch()}
        />
      </div>
    );
  }

  const data = dashboard.data;
  const revenue = data.volume_30d.reduce((sum, day) => sum + day.estimated_revenue_paise, 0);

  return (
    <div className="container-page flex flex-col gap-5 py-8">
      <header>
        <h2 className="text-xl font-semibold tracking-tight text-ink-900">Analytics</h2>
        <p className="mt-1 text-sm text-ink-600">
          Aggregates are read directly from bookings, reviews and your price book.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bookings today" value={data.today_count} hint="Asia/Kolkata" />
        <Stat label="Awaiting confirmation" value={data.pending_count} />
        <Stat
          label="Avg. confirmation time"
          value={`${data.avg_response_hours} h`}
          hint="Last 30 days"
        />
        <Stat label="Stale prices" value={data.stale_price_count} hint="Older than 30 days" />
        <Stat label="Open complaints" value={data.open_complaints} />
        <Stat label="New reviews" value={data.unread_reviews} hint="Last 7 days" />
        <Stat
          label="Estimated value"
          value={formatPaise(revenue)}
          hint="Confirmed + completed, 30 days"
        />
      </div>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h3 className="text-base font-semibold text-ink-900">Booking volume</h3>
        <p className="mt-1 text-xs text-ink-500">One bar per day over the last 30 days.</p>
        <div className="mt-4">
          <VolumeChart data={data.volume_30d} />
        </div>
      </section>
    </div>
  );
}
