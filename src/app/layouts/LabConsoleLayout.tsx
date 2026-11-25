import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Link, NavLink, Outlet, useParams } from 'react-router';

import { Skeleton } from '@/components/ui';

import { useLaboratory, useMyLaboratories } from '@/features/labs/hooks';
import { LabStatusBadge } from '@/features/labs/components/LabStatusBadge';

const TAB =
  'inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900';

const ACTIVE_TAB = 'bg-brand-50 text-brand-800 hover:bg-brand-50';

export function LabConsoleLayout() {
  const { labId } = useParams();
  const laboratoryQuery = useLaboratory(labId);
  const membershipsQuery = useMyLaboratories();

  if (laboratoryQuery.isLoading || membershipsQuery.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const membership = membershipsQuery.data?.find((row) => row.laboratory.id === labId);

  if (laboratoryQuery.isError || !laboratoryQuery.data || !membership) {
    return (
      <div className="container-page flex max-w-xl flex-col gap-3 py-20 text-center">
        <h1 className="text-xl font-semibold text-ink-900">Laboratory not available</h1>
        <p className="text-sm leading-relaxed text-ink-600">
          It does not exist, or your account is not an active member of it. Access is decided by the
          database, not by this page.
        </p>
        <p>
          <Link
            to="/lab"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Back to your laboratories
          </Link>
        </p>
      </div>
    );
  }

  const laboratory = laboratoryQuery.data;

  return (
    <div className="bg-canvas">
      <div className="border-b border-ink-200 bg-surface">
        <div className="container-page flex flex-col gap-3 py-5">
          <Link
            to="/lab"
            className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-500 hover:text-ink-800"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All laboratories
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
              {laboratory.name}
            </h1>
            <LabStatusBadge status={laboratory.status} />
            {laboratory.status === 'verified' ? (
              <Link
                to={`/laboratories/${laboratory.slug}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 underline-offset-4 hover:underline"
              >
                View public profile
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          <nav aria-label="Laboratory console" className="flex flex-wrap gap-1">
            <NavLink
              to={`/lab/${laboratory.id}`}
              end
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Overview
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/analytics`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Analytics
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/profile`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Profile
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/operations`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Address &amp; hours
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/tests`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Tests &amp; prices
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/packages`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Packages
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/bookings`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Bookings
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/verification`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Verification
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/reviews`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Reviews
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/complaints`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Complaints
            </NavLink>
            <NavLink
              to={`/lab/${laboratory.id}/staff`}
              className={({ isActive }) => (isActive ? `${TAB} ${ACTIVE_TAB}` : TAB)}
            >
              Staff
            </NavLink>
          </nav>
        </div>
      </div>

      <Outlet context={{ laboratory, role: membership.role }} />
    </div>
  );
}
