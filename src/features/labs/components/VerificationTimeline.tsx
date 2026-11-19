import { CheckCircle2, Clock, MessageSquareWarning, XCircle } from 'lucide-react';

import { formatDateTimeIST } from '@/lib/format';
import type { LaboratoryVerification } from '@/shared/types/database';

import { VerificationStatusBadge } from './LabStatusBadge';

const ICONS = {
  submitted: Clock,
  under_review: Clock,
  approved: CheckCircle2,
  rejected: XCircle,
  changes_requested: MessageSquareWarning,
} as const;

/**
 * Verification history, newest first.
 *
 * A rejection is not a dead end: the note is shown verbatim because it is the
 * only way the owner can fix the submission without contacting support.
 */
export function VerificationTimeline({
  verifications,
}: {
  verifications: LaboratoryVerification[];
}) {
  if (verifications.length === 0) {
    return (
      <p className="text-sm text-ink-600">
        No verification has been submitted yet. Complete the profile, address and documents, then
        submit for review.
      </p>
    );
  }

  return (
    <ol className="flex flex-col gap-4">
      {verifications.map((verification) => {
        const Icon = ICONS[verification.status];
        return (
          <li key={verification.id} className="flex gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-600">
              <Icon className="size-4" aria-hidden="true" />
            </span>

            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink-900">
                  Version {verification.version}
                </span>
                <VerificationStatusBadge status={verification.status} />
              </div>

              <p className="text-xs text-ink-500">
                Submitted {formatDateTimeIST(verification.submitted_at)}
                {verification.reviewed_at
                  ? ` · Reviewed ${formatDateTimeIST(verification.reviewed_at)}`
                  : ''}
              </p>

              {verification.decision_note ? (
                <p className="mt-1 rounded-lg border border-ink-200 bg-ink-50 p-3 text-sm leading-relaxed text-ink-700">
                  {verification.decision_note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
