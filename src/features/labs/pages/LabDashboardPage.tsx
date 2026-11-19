import { Building2, Plus } from 'lucide-react';
import { Link } from 'react-router';

import { ButtonLink, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateIST } from '@/lib/format';
import type { LabMemberRole } from '@/shared/types/database';

import { LabStatusBadge } from '../components/LabStatusBadge';
import { useMyLaboratories } from '../hooks';

const ROLE_LABELS: Record<LabMemberRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  staff: 'Staff',
};

export function LabDashboardPage() {
  const laboratories = useMyLaboratories();

  return (
    <div className="container-page flex flex-col gap-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your laboratories</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            Manage the profile, address and verification evidence for each laboratory you belong to.
            Only verified laboratories appear in the public directory.
          </p>
        </div>

        <ButtonLink to="/lab/new" size="lg">
          <Plus className="size-4" aria-hidden="true" />
          Add a laboratory
        </ButtonLink>
      </header>

      {laboratories.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : laboratories.isError ? (
        <ErrorState
          title="We could not load your laboratories"
          description="The request failed. This is usually temporary."
          onRetry={() => void laboratories.refetch()}
        />
      ) : laboratories.data.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No laboratories yet"
          description="Create a laboratory to add its profile, address and verification documents. Verification is required before patients can find it."
          action={<ButtonLink to="/lab/new">Add a laboratory</ButtonLink>}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {laboratories.data.map(({ laboratory, role }) => (
            <li
              key={laboratory.id}
              className="flex flex-col gap-3 rounded-card border border-ink-200 bg-surface p-5 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink-900">
                    <Link
                      to={`/lab/${laboratory.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {laboratory.name}
                    </Link>
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {ROLE_LABELS[role]} · Joined {formatDateIST(laboratory.created_at)}
                  </p>
                </div>
                <LabStatusBadge status={laboratory.status} />
              </div>

              <p className="line-clamp-2 text-sm leading-relaxed text-ink-600">
                {laboratory.description ?? 'No description yet.'}
              </p>

              <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to={`/lab/${laboratory.id}`}
                  className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  Open console
                </Link>
                <Link
                  to={`/lab/${laboratory.id}/verification`}
                  className="text-sm text-ink-600 underline-offset-4 hover:underline"
                >
                  Verification
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
