import { MessageSquareWarning } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  Textarea,
  TextField,
  useToast,
} from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatDateTimeIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';
import { useMyBookings } from '@/features/bookings/hooks';
import { usePublicLaboratories } from '@/features/labs/hooks';

import { ComplaintStatusBadge } from '../components/ComplaintStatusBadge';
import { engagementErrorDetail } from '../api/engagement';
import { useComplaints, useSubmitComplaint } from '../hooks';
import { complaintFormSchema, type ComplaintFormValues } from '../schemas';

const EMPTY: ComplaintFormValues = {
  subject: '',
  description: '',
  laboratoryId: '',
  bookingId: '',
};

export function ComplaintsPage() {
  const complaints = useComplaints();
  const labs = usePublicLaboratories();
  const bookings = useMyBookings();
  const submit = useSubmitComplaint();
  const { toast } = useToast();
  const [values, setValues] = useState<ComplaintFormValues>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof ComplaintFormValues, string>>>({});

  usePageMeta({
    title: 'Complaints',
    description: 'Raise and track a complaint about a LabScout booking.',
    canonicalPath: '/complaints',
    noindex: true,
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrors({});

    const parsed = complaintFormSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<keyof ComplaintFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ComplaintFormValues;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    try {
      await submit.mutateAsync(parsed.data);
      setValues(EMPTY);
      toast({ title: 'Complaint submitted', variant: 'success' });
    } catch (error) {
      const detail = engagementErrorDetail(error);
      if (detail) setErrors({ description: detail });
      toast({ title: toAppError(error).message, variant: 'error' });
    }
  }

  return (
    <div className="container-page flex max-w-4xl flex-col gap-8 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Complaints</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
          Tell us what went wrong. An operations specialist reviews every complaint and replies here
          and by email.
        </p>
      </header>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Raise a complaint</h2>
        <form className="mt-4 flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
          <TextField
            label="Subject"
            required
            value={values.subject}
            maxLength={200}
            error={errors.subject}
            onChange={(event) => setValues((prev) => ({ ...prev, subject: event.target.value }))}
          />
          <Textarea
            label="What happened?"
            required
            rows={5}
            value={values.description}
            maxLength={4000}
            error={errors.description}
            hint="Include dates and amounts where relevant. At least 20 characters."
            onChange={(event) =>
              setValues((prev) => ({ ...prev, description: event.target.value }))
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="complaint-lab" className="text-sm font-medium text-ink-800">
                Laboratory <span className="text-ink-500">(optional)</span>
              </label>
              <select
                id="complaint-lab"
                value={values.laboratoryId}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, laboratoryId: event.target.value }))
                }
                className="h-11 rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900"
              >
                <option value="">Not specified</option>
                {(labs.data ?? []).map(({ laboratory }) => (
                  <option key={laboratory.id} value={laboratory.id}>
                    {laboratory.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="complaint-booking" className="text-sm font-medium text-ink-800">
                Booking <span className="text-ink-500">(optional)</span>
              </label>
              <select
                id="complaint-booking"
                value={values.bookingId}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, bookingId: event.target.value }))
                }
                className="h-11 rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900"
              >
                <option value="">Not specified</option>
                {(bookings.data ?? []).map((booking) => (
                  <option key={booking.id} value={booking.id}>
                    {booking.booking_number} · {booking.laboratoryName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <Button type="submit" isLoading={submit.isPending}>
              Submit complaint
            </Button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="text-base font-semibold text-ink-900">Your complaints</h2>
        <div className="mt-3">
          {complaints.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : complaints.isError ? (
            <ErrorState
              title="We could not load your complaints"
              description="The request failed. Reload to try again."
              onRetry={() => void complaints.refetch()}
            />
          ) : (complaints.data ?? []).length === 0 ? (
            <EmptyState
              icon={MessageSquareWarning}
              title="No complaints"
              description="If something goes wrong with a booking, you can report it here."
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {complaints.data?.map((complaint) => (
                <li
                  key={complaint.id}
                  className="rounded-card border border-ink-200 bg-surface p-4 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-ink-900">{complaint.subject}</h3>
                    <ComplaintStatusBadge status={complaint.status} />
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                    {complaint.description}
                  </p>
                  {complaint.resolution ? (
                    <p className="mt-3 rounded-lg bg-success-50 p-3 text-sm text-success-800">
                      <span className="font-medium">Response:</span> {complaint.resolution}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-ink-500">
                    Raised {formatDateTimeIST(complaint.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
