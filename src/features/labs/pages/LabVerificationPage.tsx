import { CheckCircle2, Circle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { Badge, Button, ErrorState, Skeleton, useToast } from '@/components/ui';
import { formatDateTimeIST } from '@/lib/format';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { DocumentUploader, type UploadedDocument } from '../components/DocumentUploader';
import { DocumentViewerList } from '../components/DocumentViewerList';
import { VerificationStatusBadge } from '../components/LabStatusBadge';
import { VerificationTimeline } from '../components/VerificationTimeline';
import {
  useLabAddress,
  useLabHours,
  useLatestVerification,
  useSubmitVerification,
  useVerificationDocuments,
  useVerificationHistory,
} from '../hooks';
import { DOCUMENT_LABELS, requiredDocumentsFor } from '../schemas';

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

export function LabVerificationPage() {
  const { laboratory, role } = useLabConsole();
  const { toast } = useToast();

  const address = useLabAddress(laboratory.id);
  const hours = useLabHours(laboratory.id);
  const latest = useLatestVerification(laboratory.id);
  const history = useVerificationHistory(laboratory.id);
  const documents = useVerificationDocuments(latest.data?.id);
  const submitVerification = useSubmitVerification(laboratory.id);

  const [uploaded, setUploaded] = useState<UploadedDocument[]>([]);
  const [busyUploads, setBusyUploads] = useState(0);

  const requiredDocuments = requiredDocumentsFor(laboratory.gstin);
  const hasOpeningHours = (hours.data ?? []).some((day) => !day.is_closed);

  const awaitingChanges =
    latest.data?.status === 'rejected' || latest.data?.status === 'changes_requested';
  const canEdit =
    role !== 'staff' &&
    (laboratory.status === 'draft' ||
      awaitingChanges ||
      (laboratory.status === 'pending_verification' &&
        latest.data?.status === 'changes_requested'));

  const documentsComplete = requiredDocuments.every((docType) =>
    uploaded.some((document) => document.docType === docType),
  );

  const canSubmit =
    canEdit &&
    Boolean(address.data) &&
    hasOpeningHours &&
    documentsComplete &&
    busyUploads === 0 &&
    !submitVerification.isPending;

  const isLoading =
    address.isLoading ||
    hours.isLoading ||
    latest.isLoading ||
    history.isLoading ||
    documents.isLoading;

  return (
    <div className="container-page grid gap-4 py-8 lg:grid-cols-[1.2fr_1fr] lg:items-start">
      <div className="flex flex-col gap-4">
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink-900">Verification</h2>
            {latest.data ? <VerificationStatusBadge status={latest.data.status} /> : null}
          </div>

          <p className="mt-1 text-sm leading-relaxed text-ink-600">
            {laboratory.status === 'verified'
              ? 'This laboratory is verified. Keep the profile and schedule accurate; changes to identity documents require a new review.'
              : laboratory.status === 'suspended'
                ? 'This laboratory is suspended and hidden from patients. Submission is closed until the platform team reinstates it.'
                : laboratory.status === 'archived'
                  ? 'This laboratory is archived. It cannot be made public again.'
                  : awaitingChanges
                    ? 'A reviewer asked for changes. Read the note, replace the affected documents, and submit a new version.'
                    : laboratory.status === 'pending_verification'
                      ? 'Your submission is with the review team. You will see the decision here.'
                      : 'Complete every requirement below, then submit for review.'}
          </p>

          {latest.data ? (
            <div className="mt-4 flex flex-col gap-2 border-t border-ink-200 pt-4">
              <p className="text-sm text-ink-700">
                Version {latest.data.version}, submitted{' '}
                {formatDateTimeIST(latest.data.submitted_at)}
                {latest.data.reviewed_at
                  ? ` · reviewed ${formatDateTimeIST(latest.data.reviewed_at)}`
                  : ''}
              </p>

              {latest.data.decision_note ? (
                <p className="rounded-lg border border-ink-200 bg-ink-50 p-3 text-sm leading-relaxed text-ink-700">
                  {latest.data.decision_note}
                </p>
              ) : null}

              {latest.data.status === 'approved' ? (
                <Badge tone="success">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Approved
                </Badge>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">
            {canEdit ? 'Documents for this submission' : 'Submitted documents'}
          </h2>

          {isLoading ? (
            <div className="mt-3 flex flex-col gap-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : canEdit ? (
            <>
              <p className="mb-3 mt-1 text-sm leading-relaxed text-ink-600">
                PDF, JPEG or PNG, up to 5 MB each. A submission creates a new version; earlier
                versions stay on record.
              </p>

              <DocumentUploader
                labId={laboratory.id}
                uploaded={uploaded}
                requiredTypes={requiredDocuments}
                disabled={submitVerification.isPending}
                onAdd={(document) => setUploaded((current) => [...current, document])}
                onRemove={(path) =>
                  setUploaded((current) => current.filter((document) => document.path !== path))
                }
                onBusyChange={(delta) => setBusyUploads((current) => Math.max(0, current + delta))}
              />

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  isLoading={submitVerification.isPending}
                  disabled={!canSubmit}
                  onClick={() => {
                    void submitVerification
                      .mutateAsync(
                        uploaded.map((document) => ({
                          doc_type: document.docType,
                          storage_path: document.path,
                          file_name: document.fileName,
                        })),
                      )
                      .then(() => {
                        setUploaded([]);
                        toast({
                          title: 'Submitted for review',
                          description: 'An admin will review the evidence and record a decision.',
                          variant: 'success',
                        });
                      })
                      .catch(() => {
                        // The mutation error is rendered below.
                      });
                  }}
                >
                  Submit for review
                </Button>

                {busyUploads > 0 ? (
                  <span className="text-xs text-ink-500">Waiting for uploads to finish…</span>
                ) : null}
              </div>

              {submitVerification.isError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
                >
                  {submitVerification.error.message}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <div className="mt-1">
                <DocumentViewerList documents={documents.data ?? []} />
              </div>
            </>
          )}
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Checklist</h2>
          <p className="mt-1 text-sm text-ink-600">The server re-checks all of this at submit.</p>

          {isLoading ? (
            <div className="mt-4 flex flex-col gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-52" />
            </div>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              <Requirement met={Boolean(address.data)} label="Primary address" />
              <Requirement met={hasOpeningHours} label="At least one open day" />
              {requiredDocuments.map((docType) => (
                <Requirement
                  key={docType}
                  met={
                    canEdit
                      ? uploaded.some((document) => document.docType === docType)
                      : (documents.data ?? []).some((document) => document.doc_type === docType)
                  }
                  label={DOCUMENT_LABELS[docType]}
                />
              ))}
            </ul>
          )}

          {canEdit && !canSubmit ? (
            <p className="mt-4 rounded-lg border border-warning-100 bg-warning-50 p-3 text-xs leading-relaxed text-warning-700">
              Submission stays disabled until the address, the schedule and every required document
              are present.
            </p>
          ) : null}

          <p className="mt-4 text-xs leading-relaxed text-ink-500">
            Documents are private. Reviewers open them through short-lived signed links, and every
            decision is written to the audit log.
          </p>
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">History</h2>
          <div className="mt-3">
            {history.isError ? (
              <ErrorState
                title="Could not load the history"
                onRetry={() => void history.refetch()}
              />
            ) : (
              <VerificationTimeline verifications={history.data ?? []} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
