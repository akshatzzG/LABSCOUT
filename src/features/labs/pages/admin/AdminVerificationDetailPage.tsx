import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';

import { Button, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { formatDateTimeIST } from '@/lib/format';
import { useZodForm } from '@/lib/forms';

import { LabStatusBadge, VerificationStatusBadge } from '@/features/labs/components/LabStatusBadge';
import { DocumentViewerList } from '@/features/labs/components/DocumentViewerList';
import {
  useLaboratory,
  useReviewVerification,
  useVerification,
  useVerificationDocuments,
} from '@/features/labs/hooks';
import { reviewDecisionSchema, type ReviewDecisionValues } from '@/features/labs/schemas';

const DECISIONS: Array<{
  value: ReviewDecisionValues['decision'];
  label: string;
  help: string;
}> = [
  {
    value: 'approved',
    label: 'Approve',
    help: 'The laboratory becomes publicly visible and can receive bookings.',
  },
  {
    value: 'changes_requested',
    label: 'Request changes',
    help: 'The laboratory stays unpublished and can resubmit a new version.',
  },
  {
    value: 'rejected',
    label: 'Reject',
    help: 'The laboratory is unpublished. The owner can fix the problem and resubmit.',
  },
];

export function AdminVerificationDetailPage() {
  const { verificationId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const verification = useVerification(verificationId);
  const laboratory = useLaboratory(verification.data?.laboratory_id);
  const documents = useVerificationDocuments(verificationId);
  const review = useReviewVerification();

  const form = useZodForm(reviewDecisionSchema, { decision: 'approved', note: '' });

  if (verification.isLoading || laboratory.isLoading || documents.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (verification.isError || laboratory.isError || !verification.data || !laboratory.data) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="Submission not available"
          description="It may have already been decided, or the request failed."
          onRetry={() => void verification.refetch()}
        />
      </div>
    );
  }

  const alreadyDecided = !['submitted', 'under_review'].includes(verification.data.status);

  return (
    <div className="container-page flex max-w-4xl flex-col gap-6 py-10">
      <div>
        <Link
          to="/admin/verifications"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-500 hover:text-ink-800"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Queue
        </Link>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{laboratory.data.name}</h1>
          <LabStatusBadge status={laboratory.data.status} />
          <VerificationStatusBadge status={verification.data.status} />
        </div>

        <p className="mt-1 text-sm text-ink-600">
          Version {verification.data.version} · submitted{' '}
          {formatDateTimeIST(verification.data.submitted_at)}
        </p>
      </div>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Application details</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <Field label="Legal name" value={laboratory.data.legal_name ?? 'Not supplied'} />
          <Field label="GSTIN" value={laboratory.data.gstin ?? 'Not supplied'} />
          <Field
            label="Clinical Establishment registration"
            value={laboratory.data.registration_number ?? 'Not supplied'}
          />
          <Field label="Established" value={laboratory.data.established_year?.toString() ?? '—'} />
          <Field label="Phone" value={laboratory.data.phone} />
          <Field label="Email" value={laboratory.data.email} />
          <Field label="Website" value={laboratory.data.website ?? '—'} />
          <Field
            label="NABL accredited"
            value={laboratory.data.nabl_accredited ? 'Claimed' : 'Not claimed'}
          />
        </dl>

        {laboratory.data.description ? (
          <div className="mt-4 border-t border-ink-200 pt-3">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">About</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-700">
              {laboratory.data.description}
            </p>
          </div>
        ) : null}
      </section>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Evidence</h2>
        <p className="mb-3 mt-1 text-xs leading-relaxed text-ink-500">
          Links expire in five minutes and force a download. Check that the certificate names the
          legal entity above and is current.
        </p>
        <DocumentViewerList documents={documents.data ?? []} />
      </section>

      {alreadyDecided ? (
        <section className="rounded-lg border border-ink-200 bg-ink-50 p-4 text-sm text-ink-700">
          This version has already been decided. Its note is visible to the owner in their
          verification history.
        </section>
      ) : (
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Decision</h2>
          <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-ink-500">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            The note is shown verbatim to the owner. Say what you checked and, for a rejection or a
            change request, exactly what must be different next time.
          </p>

          <form
            className="mt-4 flex flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit(async (values) => {
                await review.mutateAsync({
                  verificationId: verification.data.id,
                  decision: values.decision,
                  note: values.note,
                });
                toast({
                  title: 'Decision recorded',
                  description: 'The owner can see it in their verification history.',
                  variant: 'success',
                });
                void navigate('/admin/verifications', { replace: true });
              });
            }}
          >
            {form.formError ? (
              <p
                role="alert"
                className="rounded-lg border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
              >
                {form.formError}
              </p>
            ) : null}

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-ink-900">Outcome</legend>
              {DECISIONS.map((decision) => (
                <label
                  key={decision.value}
                  htmlFor={`decision-${decision.value}`}
                  className="grid cursor-pointer grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 rounded-lg border border-ink-200 p-3 text-sm has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50"
                >
                  <input
                    id={`decision-${decision.value}`}
                    type="radio"
                    name="decision"
                    className="row-span-2 mt-0.5 size-4 accent-brand-700"
                    checked={form.values.decision === decision.value}
                    onChange={() => form.setValue('decision', decision.value)}
                  />
                  <span className="block font-medium text-ink-900">{decision.label}</span>
                  <span className="block text-xs leading-relaxed text-ink-500">
                    {decision.help}
                  </span>
                </label>
              ))}
            </fieldset>

            <Textarea
              label="Decision note"
              required
              hint="At least 20 characters. It is shown to the laboratory owner."
              rows={5}
              value={form.values.note}
              error={form.errors.note}
              onChange={(event) => form.setValue('note', event.target.value)}
            />

            <div>
              <Button
                type="submit"
                isLoading={review.isPending || form.isSubmitting}
                variant={form.values.decision === 'approved' ? 'primary' : 'danger'}
              >
                Record decision
              </Button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-0.5 break-words text-ink-800">{value}</dd>
    </div>
  );
}
