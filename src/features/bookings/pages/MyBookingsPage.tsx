import { CalendarDays, MapPin } from 'lucide-react';
import { Link } from 'react-router';

import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateIST, formatPaise, formatSlot } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { useMyBookings } from '../hooks';

export function MyBookingsPage() {
  const bookings = useMyBookings();

  usePageMeta({
    title: 'My bookings',
    description: 'Your diagnostic test booking requests in Indore.',
    canonicalPath: '/bookings',
    noindex: true,
  });

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">My bookings</h1>
          <p className="mt-1 text-sm text-ink-600">
            Requests you have sent to laboratories. The laboratory confirms or rejects each one.
          </p>
        </div>
        <Link
          to="/laboratories"
          className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Find another laboratory
        </Link>
      </div>

      {bookings.isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : bookings.isError ? (
        <ErrorState
          title="We could not load your bookings"
          description="Check your connection and try again."
          onRetry={() => void bookings.refetch()}
        />
      ) : (bookings.data ?? []).length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No booking requests yet"
          description="Compare prices, choose a laboratory and send your first booking request."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {(bookings.data ?? []).map((booking) => (
            <li
              key={booking.id}
              className="rounded-card border border-ink-200 bg-surface p-4 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium tracking-wide text-ink-500">
                    {booking.booking_number}
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-ink-900">
                    {booking.laboratoryName}
                  </h2>
                </div>
                <BookingStatusBadge status={booking.status} />
              </div>

              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-700">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4 text-brand-700" aria-hidden="true" />
                  {formatDateIST(`${booking.scheduled_date}T12:00:00+05:30`)} ·{' '}
                  {formatSlot(booking.scheduled_slot)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 text-brand-700" aria-hidden="true" />
                  {booking.collection_type === 'home_collection' ? 'Home collection' : 'Walk-in'}
                </span>
                <span className="font-semibold tabular-nums text-ink-900">
                  {formatPaise(booking.total_paise)}
                </span>
              </div>

              <div className="mt-3">
                <Link
                  to={`/bookings/${booking.id}`}
                  className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  View booking details
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div>
        <Button variant="secondary" onClick={() => window.history.back()}>
          Go back
        </Button>
      </div>
    </div>
  );
}
