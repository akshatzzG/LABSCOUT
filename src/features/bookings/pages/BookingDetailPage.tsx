import { CalendarDays, Clock, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { Button, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatDateIST, formatDateTimeIST, formatPaise, formatSlot } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { ReviewForm } from '@/features/engagement/components/ReviewForm';

import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { canPatientCancel } from '../api/bookings';
import { useBookingDetail, useBookingSettings, useTransitionBooking } from '../hooks';

export function BookingDetailPage() {
  const { bookingId } = useParams();
  const detail = useBookingDetail(bookingId);
  const settings = useBookingSettings();
  const cancel = useTransitionBooking();
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  usePageMeta({
    title: 'Booking request',
    description: 'Details and status history for your diagnostic test booking request.',
    canonicalPath: bookingId ? `/bookings/${bookingId}` : '/bookings',
    noindex: true,
  });

  async function cancelBooking() {
    if (!bookingId) return;
    setActionError(null);
    try {
      await cancel.mutateAsync({ bookingId, next: 'cancelled', reason: reason || undefined });
      toast({ title: 'Booking request cancelled', variant: 'success' });
      setReason('');
    } catch (error) {
      setActionError(toAppError(error).message);
    }
  }

  if (detail.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="This booking is not available"
          description="It may not exist, or your account may not have access to it."
          onRetry={() => void detail.refetch()}
        />
        <p className="mt-4 text-center">
          <Link
            to="/bookings"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Back to my bookings
          </Link>
        </p>
      </div>
    );
  }

  const { booking, items, timeline, laboratoryName, laboratorySlug } = detail.data;
  const canCancel = canPatientCancel(booking, settings.data ?? { slaHours: 24, cutoffHours: 4 });

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-8">
      <div>
        <Link to="/bookings" className="text-xs font-medium text-ink-500 hover:text-ink-800">
          ← My bookings
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
            {booking.booking_number}
          </h1>
          <BookingStatusBadge status={booking.status} />
        </div>
        <p className="mt-1 text-sm text-ink-600">
          Requested at {formatDateTimeIST(booking.created_at)}
        </p>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800"
        >
          {actionError}
        </p>
      ) : null}

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Appointment</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-500">Laboratory</dt>
            <dd className="mt-0.5 font-medium text-ink-900">
              {laboratorySlug ? (
                <Link
                  to={`/laboratories/${laboratorySlug}`}
                  className="text-brand-700 underline-offset-4 hover:underline"
                >
                  {laboratoryName}
                </Link>
              ) : (
                laboratoryName
              )}
            </dd>
          </div>
          <div>
            <dt className="text-ink-500">Preferred slot</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 text-ink-900">
              <CalendarDays className="size-4 text-brand-700" aria-hidden="true" />
              {formatDateIST(`${booking.scheduled_date}T12:00:00+05:30`)} ·{' '}
              {formatSlot(booking.scheduled_slot)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-500">Collection</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 text-ink-900">
              <MapPin className="size-4 text-brand-700" aria-hidden="true" />
              {booking.collection_type === 'home_collection' ? 'Home collection' : 'Walk-in'}
            </dd>
          </div>
          <div>
            <dt className="text-ink-500">Contact</dt>
            <dd className="mt-0.5 text-ink-900">
              {booking.patient_name} · {booking.patient_phone}
            </dd>
          </div>
        </dl>

        {booking.collection_type === 'home_collection' ? (
          <p className="mt-3 rounded-lg bg-canvas p-3 text-xs leading-relaxed text-ink-600">
            {[
              booking.address_line,
              booking.address_locality,
              booking.address_city,
              booking.address_pincode,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        ) : null}
        {booking.notes ? (
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            <span className="font-medium">Notes:</span> {booking.notes}
          </p>
        ) : null}
      </section>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Requested tests</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-ink-200 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Item
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Qty
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 pr-3 text-ink-900">
                    {item.name_snapshot}
                    <span className="ml-1 text-xs text-ink-500">
                      ({item.item_type === 'test' ? 'test' : 'package'})
                    </span>
                  </td>
                  <td className="py-2 pr-3 tabular-nums text-ink-700">{item.quantity}</td>
                  <td className="py-2 text-right tabular-nums text-ink-900">
                    {formatPaise(item.line_total_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex justify-between border-t border-ink-200 pt-3 text-sm">
          <span className="text-ink-600">Home collection fee</span>
          <span className="tabular-nums text-ink-900">
            {formatPaise(booking.home_collection_fee_paise)}
          </span>
        </div>
        <div className="mt-1 flex justify-between text-base font-semibold">
          <span className="text-ink-900">Total</span>
          <span className="tabular-nums text-ink-900">{formatPaise(booking.total_paise)}</span>
        </div>
        <p className="mt-2 text-xs text-ink-500">
          The laboratory verifies the final amount and availability before confirming. LabScout does
          not collect payment in this release.
        </p>
      </section>

      {booking.status === 'completed' ? (
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Review this visit</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">
            Reviews are only available after a booking is completed, and each booking can be
            reviewed once.
          </p>
          <div className="mt-4">
            <ReviewForm bookingId={booking.id} />
          </div>
        </section>
      ) : null}

      {canCancel ? (
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Cancel this request</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">
            You can cancel while the request is pending, or before the configured cutoff for a
            confirmed appointment.
          </p>
          <div className="mt-3 max-w-xl">
            <Textarea
              label="Reason (optional)"
              value={reason}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <div className="mt-3">
            <Button
              variant="danger"
              onClick={() => void cancelBooking()}
              isLoading={cancel.isPending}
            >
              Cancel booking
            </Button>
          </div>
        </section>
      ) : null}

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
          <Clock className="size-4 text-brand-700" aria-hidden="true" />
          Status history
        </h2>
        <ol className="mt-3 divide-y divide-ink-100">
          {timeline.map((event) => (
            <li key={event.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
              <span className="text-ink-800">
                {event.from_status ? `${event.from_status} → ` : ''}
                <span className="font-medium">{event.to_status}</span>
                {event.reason ? <span className="text-ink-600"> · {event.reason}</span> : null}
              </span>
              <time className="text-xs text-ink-500" dateTime={event.created_at}>
                {formatDateTimeIST(event.created_at)}
              </time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
