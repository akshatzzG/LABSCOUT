import { Badge } from '@/components/ui';
import type { BookingStatus } from '@/shared/types/database';

const STATUS: Record<
  BookingStatus,
  { label: string; tone: 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' }
> = {
  pending: { label: 'Pending', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  completed: { label: 'Completed', tone: 'brand' },
  rejected: { label: 'Rejected', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  no_show: { label: 'No show', tone: 'danger' },
  expired: { label: 'Expired', tone: 'neutral' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const value = STATUS[status];
  return <Badge tone={value.tone}>{value.label}</Badge>;
}
