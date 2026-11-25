import { MessageSquareWarning } from 'lucide-react';
import { useState } from 'react';

import { Button, EmptyState, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatDateTimeIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { ComplaintStatusBadge } from '../components/ComplaintStatusBadge';
import { engagementErrorDetail } from '../api/engagement';
import { useAdminUsers, useAssignComplaint, useComplaints, useSetComplaintStatus } from '../hooks';
import { complaintResolutionSchema } from '../schemas';

export function AdminComplaintsPage() {
  const complaints = useComplaints();
  const admins = useAdminUsers();
  const assign = useAssignComplaint();
  const setStatus = useSetComplaintStatus();
  const { toast } = useToast();

  const [expanded, setExpanded] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'resolved' | 'dismissed'>('resolved');
  const [resolution, setResolution] = useState('');
  const [error, setError] = useState<string | null>(null);

  usePageMeta({
    title: 'Complaints · Admin',
    description: 'Triage and resolve patient complaints.',
    canonicalPath: '/admin/complaints',
    noindex: true,
  });

  async function handleAssign(id: string, assignee: string) {
    if (!assignee) return;
    try {
      await assign.mutateAsync({ complaintId: id, assignee });
      toast({ title: 'Complaint assigned', variant: 'success' });
    } catch (cause) {
      toast({ title: toAppError(cause).message, variant: 'error' });
    }
  }

  async function handleResolve(id: string) {
    setError(null);
    const parsed = complaintResolutionSchema.safeParse({ status: outcome, resolution });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the resolution text.');
      return;
    }

    try {
      await setStatus.mutateAsync({ complaintId: id, ...parsed.data });
      setExpanded(null);
      setResolution('');
      toast({ title: 'Complaint closed', variant: 'success' });
    } catch (cause) {
      setError(engagementErrorDetail(cause) ?? toAppError(cause).message);
    }
  }

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Complaints</h1>
        <p className="mt-1 text-sm text-ink-600">
          Triage assigns an owner and sends the patient an update. Closing requires a written
          resolution; every action is recorded in the audit log.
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
      ) : (complaints.data ?? []).length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title="No complaints"
          description="New submissions appear here immediately."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {complaints.data?.map((complaint) => {
            const isOpen = complaint.status === 'open' || complaint.status === 'under_review';
            const isExpanded = expanded === complaint.id;

            return (
              <li
                key={complaint.id}
                className="rounded-card border border-ink-200 bg-surface p-4 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink-900">{complaint.subject}</h2>
                    <p className="mt-1 text-xs text-ink-500">
                      {formatDateTimeIST(complaint.created_at)} ·{' '}
                      {complaint.laboratory_id ? 'Laboratory complaint' : 'General'}
                    </p>
                  </div>
                  <ComplaintStatusBadge status={complaint.status} />
                </div>

                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                  {complaint.description}
                </p>

                {complaint.resolution ? (
                  <p className="mt-3 rounded-lg bg-success-50 p-3 text-sm text-success-800">
                    <span className="font-medium">Resolution:</span> {complaint.resolution}
                  </p>
                ) : null}

                {isOpen ? (
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink-100 pt-3">
                    <label
                      className="text-xs font-medium text-ink-600"
                      htmlFor={`assign-${complaint.id}`}
                    >
                      Assign to
                    </label>
                    <select
                      id={`assign-${complaint.id}`}
                      value={complaint.assigned_to ?? ''}
                      disabled={assign.isPending}
                      onChange={(event) => void handleAssign(complaint.id, event.target.value)}
                      className="h-9 rounded-lg border border-ink-200 bg-surface px-2 text-xs text-ink-800"
                    >
                      <option value="">Unassigned</option>
                      {(admins.data ?? []).map((admin) => (
                        <option key={admin.id} value={admin.id}>
                          {admin.full_name}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setExpanded(isExpanded ? null : complaint.id);
                        setError(null);
                        setResolution('');
                      }}
                    >
                      {isExpanded ? 'Cancel' : 'Close complaint'}
                    </Button>
                  </div>
                ) : null}

                {isOpen && isExpanded ? (
                  <div className="mt-3 flex flex-col gap-3 rounded-lg bg-canvas p-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`status-${complaint.id}`}
                        className="text-xs font-medium text-ink-800"
                      >
                        Outcome
                      </label>
                      <select
                        id={`status-${complaint.id}`}
                        value={outcome}
                        onChange={(event) =>
                          setOutcome(event.target.value as 'resolved' | 'dismissed')
                        }
                        className="h-9 rounded-lg border border-ink-200 bg-surface px-2 text-xs text-ink-800"
                      >
                        <option value="resolved">Resolved</option>
                        <option value="dismissed">Dismissed</option>
                      </select>
                    </div>
                    <Textarea
                      label="Resolution shown to the patient"
                      value={resolution}
                      rows={3}
                      maxLength={1000}
                      onChange={(event) => setResolution(event.target.value)}
                    />
                    {error ? (
                      <p role="alert" className="text-xs font-medium text-danger-700">
                        {error}
                      </p>
                    ) : null}
                    <div>
                      <Button
                        size="sm"
                        isLoading={setStatus.isPending}
                        onClick={() => void handleResolve(complaint.id)}
                      >
                        Save outcome
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
