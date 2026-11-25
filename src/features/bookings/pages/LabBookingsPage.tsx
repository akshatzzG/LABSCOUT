import { useState } from 'react';
import { Link } from 'react-router';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { Badge, Button, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatDateIST, formatPaise, formatSlot } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';
import type { BookingStatus } from '@/shared/types/database';

import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { useLabBookings, useTransitionBooking } from '../hooks';

type PendingAction = {
  bookingId: string;
  next: BookingStatus;
} | null;

export function LabBookingsPage() {
  const { laboratory, role } = useLabConsole();
  const bookings = useLabBookings(laboratory.id);
  const transition = useTransitionBooking();
  const { toast } = useToast();
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  usePageMeta({
    title: 'Booking inbox',
    description: 'Booking requests for this laboratory.',
    canonicalPath: `/lab/${laboratory.id}/bookings`,
    noindex: true,
  });

  async function act(bookingId: string, next: BookingStatus, actionReason?: string) {
    setActionError(null);
    try {
      const result = await transition.mutateAsync({ bookingId, next, reason: actionReason });
      toast({ title: `Booking ${result.status}`, variant: 'success' });
      setPendingAction(null);
      setReason('');
    } catch (error) {
      setActionError(toAppError(error).message);
    }
  }

  function startReasonedAction(bookingId: string, next: BookingStatus) {
    setActionError(null);
    setReason('');
    setPendingAction({ bookingId, next });
  }

  return (
    <div className="container-page flex flex-col gap-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-ink-900">Booking inbox</h2>
          <p className="mt-1 text-sm text-ink-600">
            Confirm, reject or complete requests. Every change is recorded in the booking timeline.
          </p>
        </div>
        <Badge tone="neutral">{role}</Badge>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800"
        >
          {actionError}
        </p>
      ) : null}

      {bookings.isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : bookings.isError ? (
        <ErrorState
          title="The booking inbox could not load"
          description="Retry to see requests for this laboratory."
          onRetry={() => void bookings.refetch()}
        />
      ) : (bookings.data ?? []).length === 0 ? (
        <div className="rounded-card border border-dashed border-ink-300 bg-surface p-10 text-center">
          <p className="text-sm font-medium text-ink-900">No booking requests yet</p>
          <p className="mt-1 text-sm text-ink-600">
            When patients send requests, they will appear here for confirmation.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-ink-200 bg-surface shadow-card">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <caption className="sr-only">Booking requests for {laboratory.name}</caption>
            <thead className="border-b border-ink-200 bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Request
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Patient
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Slot
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Collection
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Total
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {(bookings.data ?? []).map((booking) => (
                <tr key={booking.id} className="align-top">
                  <td className="px-3 py-3">
                    <Link
                      to={`/bookings/${booking.id}`}
                      className="font-medium text-brand-700 underline-offset-4 hover:underline"
                    >
                      {booking.booking_number}
                    </Link>
                    <div className="mt-1">
                      <BookingStatusBadge status={booking.status} />
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-ink-900">{booking.patient_name}</p>
                    <p className="text-xs text-ink-500">{booking.patient_phone}</p>
                  </td>
                  <td className="px-3 py-3 text-ink-800">
                    {formatDateIST(`${booking.scheduled_date}T12:00:00+05:30`)}
                    <span className="mt-0.5 block text-xs text-ink-500">
                      {formatSlot(booking.scheduled_slot)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-ink-700">
                    {booking.collection_type === 'home_collection' ? 'Home' : 'Walk-in'}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums text-ink-900">
                    {formatPaise(booking.total_paise)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {booking.status === 'pending' ? (
                        <>
                          <Button
                            size="sm"
                            isLoading={
                              transition.isPending && pendingAction?.bookingId === booking.id
                            }
                            aria-label={`Confirm booking ${booking.booking_number}`}
                            onClick={() => void act(booking.id, 'confirmed')}
                          >
                            Confirm
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-label={`Reject booking ${booking.booking_number}`}
                            onClick={() => startReasonedAction(booking.id, 'rejected')}
                          >
                            Reject
                          </Button>
                        </>
                      ) : null}

                      {booking.status === 'confirmed' ? (
                        <>
                          <Button
                            size="sm"
                            isLoading={
                              transition.isPending && pendingAction?.bookingId === booking.id
                            }
                            aria-label={`Complete booking ${booking.booking_number}`}
                            onClick={() => void act(booking.id, 'completed')}
                          >
                            Complete
                          </Button>
                          {role !== 'staff' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              aria-label={`Cancel booking ${booking.booking_number}`}
                              onClick={() => startReasonedAction(booking.id, 'cancelled')}
                            >
                              Cancel
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pendingAction ? (
        <section className="max-w-xl rounded-card border border-ink-200 bg-surface p-4 shadow-card">
          <h3 className="text-sm font-semibold text-ink-900">
            {pendingAction.next === 'rejected' ? 'Reject request' : 'Cancel confirmed booking'}
          </h3>
          <p className="mt-1 text-xs text-ink-600">
            Give a reason of at least 10 characters. The patient is notified.
          </p>
          <div className="mt-3">
            <Textarea
              label="Reason"
              required
              value={reason}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <div className="mt-3 flex gap-2">
            <Button
              size="sm"
              variant="danger"
              isLoading={transition.isPending}
              onClick={() => void act(pendingAction.bookingId, pendingAction.next, reason)}
            >
              Confirm action
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPendingAction(null)}>
              Keep booking
            </Button>
          </div>
        </section>
      ) : null}

      <p className="text-xs leading-relaxed text-ink-500">
        State changes are sent through a database RPC that locks the booking row. A second confirm
        or cancel from another session cannot overwrite the first one.
      </p>
    </div>
  );
}
