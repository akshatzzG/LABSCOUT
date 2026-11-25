import { Badge } from '@/components/ui';
import type { ComplaintStatus } from '@/shared/types/database';

const TONES: Record<ComplaintStatus, 'neutral' | 'info' | 'success' | 'warning'> = {
  open: 'warning',
  under_review: 'info',
  resolved: 'success',
  dismissed: 'neutral',
};

const LABELS: Record<ComplaintStatus, string> = {
  open: 'Open',
  under_review: 'Under review',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  return <Badge tone={TONES[status]}>{LABELS[status]}</Badge>;
}
