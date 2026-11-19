import { Badge } from '@/components/ui';
import type { LaboratoryStatus, VerificationStatus } from '@/shared/types/database';

import { LAB_STATUS_LABELS, VERIFICATION_STATUS_LABELS } from '../schemas';

const STATUS_TONES: Record<
  LaboratoryStatus,
  'neutral' | 'warning' | 'success' | 'danger' | 'info'
> = {
  draft: 'neutral',
  pending_verification: 'warning',
  verified: 'success',
  rejected: 'danger',
  suspended: 'danger',
  archived: 'neutral',
};

const VERIFICATION_TONES: Record<
  VerificationStatus,
  'neutral' | 'warning' | 'success' | 'danger' | 'info'
> = {
  submitted: 'info',
  under_review: 'warning',
  approved: 'success',
  rejected: 'danger',
  changes_requested: 'warning',
};

export function LabStatusBadge({
  status,
  className,
}: {
  status: LaboratoryStatus;
  className?: string;
}) {
  return (
    <Badge tone={STATUS_TONES[status]} className={className}>
      {LAB_STATUS_LABELS[status]}
    </Badge>
  );
}

export function VerificationStatusBadge({ status }: { status: VerificationStatus }) {
  return <Badge tone={VERIFICATION_TONES[status]}>{VERIFICATION_STATUS_LABELS[status]}</Badge>;
}
