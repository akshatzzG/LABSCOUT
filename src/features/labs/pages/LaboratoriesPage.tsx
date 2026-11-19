import { FlaskConical, MapPin, Search, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';

import { Badge, EmptyState, ErrorState, Input, Skeleton } from '@/components/ui';
import { formatPaise } from '@/lib/format';

import { usePublicLaboratories } from '../hooks';

export function LaboratoriesPage() {
  const laboratories = usePublicLaboratories();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return laboratories.data ?? [];

    return (laboratories.data ?? []).filter(({ laboratory, locality }) =>
      [laboratory.name, locality ?? '', laboratory.description ?? '']
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [laboratories.data, query]);

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-ink-900">
          Laboratories in Indore
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">
          Every laboratory listed here has had its Clinical Establishment registration and owner
          identity checked by the LabScout team. Suspended laboratories are removed immediately.
        </p>
      </header>

      <div className="flex max-w-md flex-col gap-1.5">
        <label htmlFor="laboratory-search" className="text-sm font-medium text-ink-800">
          Search
        </label>
        <span className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <Input
            id="laboratory-search"
            type="search"
            placeholder="Name, area or service"
            className="pl-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </span>
      </div>

      {laboratories.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : laboratories.isError ? (
        <ErrorState
          title="We could not load the directory"
          description="The request failed. Reload to try again."
          onRetry={() => void laboratories.refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title={query ? 'No laboratory matches that search' : 'No laboratories listed yet'}
          description={
            query
              ? 'Try a shorter search, or clear it to see every listed laboratory.'
              : 'Verified partner laboratories will appear here as they are approved.'
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filtered.map(({ laboratory, locality }) => (
            <li
              key={laboratory.id}
              className="flex flex-col gap-3 rounded-card border border-ink-200 bg-surface p-5 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-lg font-semibold text-ink-900">
                  <Link
                    to={`/laboratories/${laboratory.slug}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {laboratory.name}
                  </Link>
                </h2>
                {laboratory.nabl_accredited ? (
                  <Badge tone="success">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    NABL accredited
                  </Badge>
                ) : (
                  <Badge tone="info">Verified</Badge>
                )}
              </div>

              {locality ? (
                <p className="flex items-center gap-1.5 text-sm text-ink-600">
                  <MapPin className="size-4 shrink-0 text-brand-700" aria-hidden="true" />
                  {locality}
                </p>
              ) : null}

              <p className="line-clamp-3 text-sm leading-relaxed text-ink-600">
                {laboratory.description ?? 'No description provided.'}
              </p>

              {laboratory.home_collection_available ? (
                <p className="text-xs text-ink-500">
                  Home collection available
                  {laboratory.home_collection_fee_paise > 0
                    ? ` · ${formatPaise(laboratory.home_collection_fee_paise)} visit fee`
                    : ''}
                </p>
              ) : null}

              <Link
                to={`/laboratories/${laboratory.slug}`}
                className="mt-auto text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
              >
                View laboratory
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
