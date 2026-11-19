import { CheckCircle2, Circle, ExternalLink, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';

import { Badge, Skeleton } from '@/components/ui';
import { formatDateIST } from '@/lib/format';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import {
  useLabAddress,
  useLabHours,
  useLatestVerification,
  useVerificationDocuments,
  useVerificationGaps,
} from '../hooks';
import { LabStatusBadge, VerificationStatusBadge } from '../components/LabStatusBadge';
import { requiredDocumentsFor, DOCUMENT_LABELS } from '../schemas';

function Requirement({ met, label }: { met: boolean; label: string }) {
  const Icon = met ? CheckCircle2 : Circle;
  return (
    <li className="flex items-center gap-2 text-sm text-ink-700">
      <Icon
        className={met ? 'size-4 text-success-600' : 'size-4 text-ink-300'}
        aria-hidden="true"
      />
      <span>{label}</span>
      <span className="sr-only">{met ? ' — complete' : ' — not complete'}</span>
    </li>
  );
}

export function LabOverviewPage() {
  const { laboratory } = useLabConsole();
  const address = useLabAddress(laboratory.id);
  const hours = useLabHours(laboratory.id);
  const latest = useLatestVerification(laboratory.id);
  const gaps = useVerificationGaps(laboratory.id);
  const documents = useVerificationDocuments(latest.data?.id);

  const requiredDocuments = requiredDocumentsFor(laboratory.gstin);
  const uploadedTypes = new Set((documents.data ?? []).map((document) => document.doc_type));
  const hasOpeningHours = (hours.data ?? []).some((day) => !day.is_closed);

  const isLoading =
    address.isLoading ||
    hours.isLoading ||
    latest.isLoading ||
    gaps.isLoading ||
    documents.isLoading;

  return (
    <div className="container-page grid gap-4 py-8 lg:grid-cols-[1.3fr_1fr] lg:items-start">
      <div className="flex flex-col gap-4">
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Public listing</h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <LabStatusBadge status={laboratory.status} />
            {laboratory.status === 'verified' ? (
              <>
                <Badge tone="success">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Visible to patients
                </Badge>
                <Link
                  to={`/laboratories/${laboratory.slug}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  Open public profile
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <p className="text-sm text-ink-600">
                Not public. The laboratory appears in the directory only after approval.
              </p>
            )}
          </div>

          {laboratory.verified_at ? (
            <p className="mt-3 text-xs text-ink-500">
              Verified {formatDateIST(laboratory.verified_at)}
            </p>
          ) : null}

          {laboratory.status === 'suspended' ? (
            <p className="mt-3 rounded-lg border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700">
              This laboratory is suspended. It is hidden from patients and cannot receive new
              bookings. Contact the platform team for reinstatement.
            </p>
          ) : null}
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-900">Verification</h2>
            {latest.data ? <VerificationStatusBadge status={latest.data.status} /> : null}
          </div>

          {latest.data ? (
            <div className="mt-3 flex flex-col gap-2 text-sm text-ink-700">
              <p>
                Version {latest.data.version}, submitted {formatDateIST(latest.data.submitted_at)}.
              </p>
              {latest.data.decision_note ? (
                <p className="rounded-lg border border-ink-200 bg-ink-50 p-3 text-sm leading-relaxed">
                  {latest.data.decision_note}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-600">
              No submission yet. Complete the checklist and submit the mandatory documents.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to={`/lab/${laboratory.id}/verification`}
              className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              {latest.data?.status === 'rejected' || latest.data?.status === 'changes_requested'
                ? 'Fix and resubmit'
                : 'Open verification'}
            </Link>
            <Link
              to={`/lab/${laboratory.id}/profile`}
              className="text-sm text-ink-600 underline-offset-4 hover:underline"
            >
              Edit profile
            </Link>
          </div>
        </section>
      </div>

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Before you can submit</h2>
        <p className="mt-1 text-sm text-ink-600">
          The server checks these again when you press submit.
        </p>

        {isLoading ? (
          <div className="mt-4 flex flex-col gap-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-56" />
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-2.5">
            <Requirement met={Boolean(address.data)} label="Primary address" />
            <Requirement met={hasOpeningHours} label="Opening hours" />
            {requiredDocuments.map((docType) => (
              <Requirement
                key={docType}
                met={uploadedTypes.has(docType)}
                label={DOCUMENT_LABELS[docType]}
              />
            ))}
          </ul>
        )}

        {gaps.data && gaps.data.length > 0 ? (
          <p className="mt-4 rounded-lg border border-warning-100 bg-warning-50 p-3 text-xs leading-relaxed text-warning-700">
            Still missing: {gaps.data.map((gap) => gap.replace(/_/g, ' ')).join(', ')}.
          </p>
        ) : null}

        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Documents are stored privately. Only you and platform reviewers can open them, through
          expiring links.
        </p>
      </section>
    </div>
  );
}
