import { Building2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { Button, EmptyState, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { formatDateIST } from '@/lib/format';
import type { Laboratory, LaboratoryStatus } from '@/shared/types/database';

import { LabStatusBadge } from '@/features/labs/components/LabStatusBadge';
import { useAllLaboratories, useSetLaboratoryStatus } from '@/features/labs/hooks';

export function AdminLaboratoriesPage() {
  const laboratories = useAllLaboratories();

  return (
    <div className="container-page flex flex-col gap-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Laboratories</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            Every laboratory on the platform, including drafts. Suspending hides a verified
            laboratory from patients immediately; archiving retires it permanently. Both require a
            reason.
          </p>
        </div>
        <Link
          to="/admin/catalog"
          className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Canonical catalog
        </Link>
      </header>

      {laboratories.isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : laboratories.isError ? (
        <ErrorState
          title="We could not load the laboratories"
          onRetry={() => void laboratories.refetch()}
        />
      ) : (laboratories.data ?? []).length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No laboratories yet"
          description="Nothing has been created on the platform."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {(laboratories.data ?? []).map((laboratory) => (
            <LabRow key={laboratory.id} laboratory={laboratory} />
          ))}
        </ul>
      )}
    </div>
  );
}

function LabRow({ laboratory }: { laboratory: Laboratory }) {
  const { toast } = useToast();
  const mutation = useSetLaboratoryStatus(laboratory.id);
  const [pendingAction, setPendingAction] = useState<Extract<
    LaboratoryStatus,
    'suspended' | 'verified' | 'archived'
  > | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const requiresNote = pendingAction === 'suspended' || pendingAction === 'archived';

  async function confirm() {
    if (!pendingAction) return;

    const trimmed = note.trim();
    if (requiresNote && trimmed.length < 10) {
      setError('Give a reason of at least 10 characters.');
      return;
    }

    setError(null);
    try {
      await mutation.mutateAsync({
        status: pendingAction,
        note: requiresNote ? trimmed : undefined,
      });
      toast({
        title:
          pendingAction === 'suspended'
            ? 'Laboratory suspended'
            : pendingAction === 'archived'
              ? 'Laboratory archived'
              : 'Laboratory reinstated',
        variant: 'success',
      });
      setPendingAction(null);
      setNote('');
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : 'The action failed.');
    }
  }

  return (
    <li className="rounded-card border border-ink-200 bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-ink-900">{laboratory.name}</h2>
            <LabStatusBadge status={laboratory.status} />
          </div>
          <p className="text-xs text-ink-500">
            {laboratory.phone} · {laboratory.email} · created {formatDateIST(laboratory.created_at)}
          </p>
          <p className="text-xs text-ink-500">
            {laboratory.gstin ? `GSTIN ${laboratory.gstin} · ` : ''}
            {laboratory.nabl_accredited ? 'NABL claimed' : 'NABL not claimed'}
            {laboratory.verified_at ? ` · verified ${formatDateIST(laboratory.verified_at)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {laboratory.status === 'verified' ? (
            <>
              <Link
                to={`/laboratories/${laboratory.slug}`}
                className="text-sm text-ink-600 underline-offset-4 hover:underline"
              >
                Public profile
              </Link>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setPendingAction('suspended');
                  setNote('');
                  setError(null);
                }}
              >
                Suspend
              </Button>
            </>
          ) : null}

          {laboratory.status === 'suspended' ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setPendingAction('verified');
                setNote('');
                setError(null);
              }}
            >
              Reinstate
            </Button>
          ) : null}

          {laboratory.status !== 'archived' ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setPendingAction('archived');
                setNote('');
                setError(null);
              }}
            >
              Archive
            </Button>
          ) : null}
        </div>
      </div>

      {pendingAction ? (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-ink-200 bg-ink-50 p-3">
          <p className="text-sm text-ink-700">
            {pendingAction === 'suspended'
              ? 'Suspending hides this laboratory from patients and stops new bookings.'
              : pendingAction === 'archived'
                ? 'Archiving is permanent. The laboratory cannot be made public again.'
                : 'Reinstating restores the previous verified listing.'}
          </p>

          {requiresNote ? (
            <Textarea
              label="Reason"
              required
              rows={3}
              hint="At least 10 characters. Stored in the audit log."
              value={note}
              error={error ?? undefined}
              onChange={(event) => {
                setNote(event.target.value);
                setError(null);
              }}
            />
          ) : (
            <p className="text-xs text-ink-500">No reason is needed to reinstate.</p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={pendingAction === 'verified' ? 'primary' : 'danger'}
              isLoading={mutation.isPending}
              onClick={() => void confirm()}
            >
              Confirm
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => setPendingAction(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
