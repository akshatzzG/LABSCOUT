import { ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router';

import { EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateTimeIST } from '@/lib/format';

import { VerificationStatusBadge } from '@/features/labs/components/LabStatusBadge';
import { useVerificationQueue } from '@/features/labs/hooks';

export function AdminVerificationsPage() {
  const queue = useVerificationQueue();

  return (
    <div className="container-page flex flex-col gap-6 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Verification queue</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
          Laboratories waiting for a decision, oldest submission first. Every decision records your
          note in the audit log and is shown to the owner.
        </p>
      </header>

      {queue.isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : queue.isError ? (
        <ErrorState
          title="We could not load the queue"
          description="The request failed. Reload to try again."
          onRetry={() => void queue.refetch()}
        />
      ) : (queue.data ?? []).length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Nothing waiting"
          description="New submissions appear here as soon as a laboratory sends one."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.data?.map(({ verification, laboratory }) => (
            <li
              key={verification.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-ink-200 bg-surface p-4 shadow-card"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-ink-900">{laboratory.name}</h2>
                  <VerificationStatusBadge status={verification.status} />
                </div>
                <p className="text-xs text-ink-500">
                  Version {verification.version} · submitted{' '}
                  {formatDateTimeIST(verification.submitted_at)}
                  {laboratory.gstin ? ` · GSTIN ${laboratory.gstin}` : ''}
                </p>
                <p className="text-xs text-ink-500">
                  {laboratory.phone} · {laboratory.email}
                </p>
              </div>

              <Link
                to={`/admin/verifications/${verification.id}`}
                className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
              >
                Review submission
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
