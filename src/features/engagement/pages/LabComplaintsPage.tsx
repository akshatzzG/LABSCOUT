import { useLabConsole } from '@/app/layouts/useLabConsole';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateTimeIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { ComplaintStatusBadge } from '../components/ComplaintStatusBadge';
import { useComplaints } from '../hooks';

export function LabComplaintsPage() {
  const { laboratory } = useLabConsole();
  const complaints = useComplaints();

  usePageMeta({
    title: `Complaints · ${laboratory.name}`,
    description: 'Complaints raised about this laboratory.',
    canonicalPath: `/lab/${laboratory.id}/complaints`,
    noindex: true,
  });

  const rows = (complaints.data ?? []).filter(
    (complaint) => complaint.laboratory_id === laboratory.id,
  );

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-8">
      <header>
        <h2 className="text-xl font-semibold tracking-tight text-ink-900">Complaints</h2>
        <p className="mt-1 text-sm text-ink-600">
          Complaints naming this laboratory. LabScout operations owns triage and resolution.
        </p>
      </header>

      {complaints.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : complaints.isError ? (
        <ErrorState
          title="We could not load complaints"
          description="Reload to try again."
          onRetry={() => void complaints.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No complaints"
          description="Nothing has been raised about this laboratory yet."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((complaint) => (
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
                  <span className="font-medium">Resolution:</span> {complaint.resolution}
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
  );
}
