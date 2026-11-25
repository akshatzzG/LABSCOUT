import { Bell, CalendarDays, ClipboardList, Star } from 'lucide-react';
import { Link } from 'react-router';

import { ButtonLink, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateIST, formatSlot } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { usePatientDashboard } from '../hooks';

function Metric({
  label,
  value,
  icon: Icon,
  to,
}: {
  label: string;
  value: number;
  icon: typeof Bell;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="rounded-card border border-ink-200 bg-surface p-4 shadow-card transition-colors hover:border-brand-300"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-ink-600">{label}</span>
        <Icon className="size-4 text-brand-700" aria-hidden="true" />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-ink-900">{value}</p>
    </Link>
  );
}

export function DashboardPage() {
  const dashboard = usePatientDashboard();

  usePageMeta({
    title: 'Your dashboard',
    description: 'Your bookings, reviews and notifications on LabScout.',
    canonicalPath: '/dashboard',
    noindex: true,
  });

  if (dashboard.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="We could not load your dashboard"
          description="The request failed. Reload to try again."
          onRetry={() => void dashboard.refetch()}
        />
      </div>
    );
  }

  const data = dashboard.data;

  return (
    <div className="container-page flex flex-col gap-6 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Your dashboard</h1>
        <p className="mt-1 text-sm text-ink-600">
          A live view of your bookings, reviews and support requests.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Upcoming bookings"
          value={data.upcoming_count}
          icon={CalendarDays}
          to="/bookings"
        />
        <Metric label="Past bookings" value={data.past_count} icon={ClipboardList} to="/bookings" />
        <Metric label="Reviews to write" value={data.reviewable_count} icon={Star} to="/bookings" />
        <Metric
          label="Unread notifications"
          value={data.unread_count}
          icon={Bell}
          to="/notifications"
        />
      </div>

      {data.next_booking ? (
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Next appointment</h2>
          <p className="mt-2 text-sm text-ink-700">
            <span className="font-medium">{data.next_booking.laboratory_name}</span> ·{' '}
            {formatDateIST(`${data.next_booking.scheduled_date}T12:00:00+05:30`)} ·{' '}
            {formatSlot(data.next_booking.scheduled_slot)}
          </p>
          <p className="mt-1 text-xs text-ink-500">Booking {data.next_booking.booking_number}</p>
          <div className="mt-4">
            <ButtonLink to={`/bookings/${data.next_booking.id}`} variant="secondary" size="sm">
              View booking
            </ButtonLink>
          </div>
        </section>
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="No upcoming appointments"
          description="Search for a test and send a booking request when you are ready."
          action={<ButtonLink to="/search">Find a test</ButtonLink>}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Your reviews</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            {data.reviewable_count > 0
              ? `You have ${data.reviewable_count} completed booking${data.reviewable_count === 1 ? '' : 's'} waiting for a review.`
              : 'You are all caught up. Reviews can be added after a booking is completed.'}
          </p>
          <p className="mt-3">
            <Link
              to="/bookings"
              className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Go to my bookings
            </Link>
          </p>
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Support</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            {data.open_complaints > 0
              ? `${data.open_complaints} complaint${data.open_complaints === 1 ? ' is' : 's are'} still open.`
              : 'No open complaints. You can raise one if something goes wrong.'}
          </p>
          <p className="mt-3">
            <Link
              to="/complaints"
              className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Complaints
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
