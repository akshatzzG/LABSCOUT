import { Building2, LocateFixed, RotateCcw } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button, EmptyState, ErrorState, Input, Skeleton } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

import { LaboratoryCard } from '@/features/discovery/components/LaboratoryCard';
import { SearchField } from '@/features/discovery/components/SearchField';
import { useInfiniteLaboratories } from '@/features/discovery/hooks';
import {
  EMPTY_LABORATORY_FILTERS,
  LABORATORY_SORT_LABELS,
  LABORATORY_SORTS,
  parseLaboratoryFilters,
  toLaboratoryParams,
  type LaboratorySort,
} from '@/features/discovery/searchParams';
import { useGeolocation } from '@/features/discovery/useGeolocation';

export function LaboratoriesPage() {
  const [params, setParams] = useSearchParams();
  const filters = parseLaboratoryFilters(params);
  const id = useId();
  const geo = useGeolocation();
  const [locality, setLocality] = useState(filters.locality);

  useEffect(() => {
    setLocality(filters.locality);
  }, [filters.locality]);

  const laboratories = useInfiniteLaboratories({
    query: filters.q || undefined,
    locality: filters.locality || undefined,
    homeCollection: filters.homeCollection,
    sort: filters.sort,
    lat: geo.coordinates?.lat ?? null,
    lng: geo.coordinates?.lng ?? null,
  });

  const items = (laboratories.data?.pages ?? []).flat();
  const total = laboratories.data?.pages[0]?.[0]?.total_count ?? 0;
  const isFiltered =
    Boolean(filters.q || filters.locality) || filters.homeCollection || filters.sort !== 'rating';

  usePageMeta({
    title: 'Laboratories in Indore',
    description:
      'Browse verified pathology laboratories in Indore. Compare areas, ratings, listed tests, home collection and the lowest published price.',
    canonicalPath: '/laboratories',
    noindex: isFiltered,
  });

  function update(patch: Partial<typeof filters>) {
    const next = { ...filters, ...patch };
    setParams(toLaboratoryParams(next), { replace: true });
  }

  function reset() {
    setParams(toLaboratoryParams(EMPTY_LABORATORY_FILTERS), { replace: true });
  }

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-brand-700">Directory</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
          Laboratories in Indore
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">
          Every laboratory listed here has had its Clinical Establishment registration and owner
          identity checked by the LabScout team. Suspended laboratories are removed immediately.
        </p>
      </header>

      <div className="grid gap-4 rounded-card border border-ink-200 bg-surface p-4 shadow-card sm:p-5 lg:grid-cols-[1fr_22rem] lg:items-start">
        <SearchField
          label="Search laboratories"
          initialValue={filters.q}
          placeholder="Name, area or service"
          hint="Press Enter to search. Results update without a full page reload."
          onSubmit={(q) => update({ q })}
        />

        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            update({ locality });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-locality`} className="text-sm font-medium text-ink-800">
              Area or pincode
            </label>
            <Input
              id={`${id}-locality`}
              value={locality}
              placeholder="Vijay Nagar or 452010"
              onChange={(event) => setLocality(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" variant="secondary">
              Apply area
            </Button>
            {isFiltered ? (
              <Button type="button" size="sm" variant="ghost" onClick={reset}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset
              </Button>
            ) : null}
          </div>
        </form>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end lg:col-span-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-sort`} className="text-xs font-medium text-ink-700">
              Sort by
            </label>
            <select
              id={`${id}-sort`}
              value={filters.sort}
              onChange={(event) => update({ sort: event.target.value as LaboratorySort })}
              className="h-11 rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900 shadow-xs focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            >
              {LABORATORY_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {LABORATORY_SORT_LABELS[sort]}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex h-11 items-center gap-2 text-sm text-ink-700">
            <input
              type="checkbox"
              checked={filters.homeCollection}
              onChange={(event) => update({ homeCollection: event.target.checked })}
              className="size-4 rounded border-ink-300 text-brand-700 focus:ring-brand-600/30"
            />
            Home collection only
          </label>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {geo.coordinates ? (
              <>
                <span className="text-xs text-success-700">Location on for distance</span>
                <Button type="button" size="sm" variant="ghost" onClick={geo.clear}>
                  Clear location
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                isLoading={geo.status === 'requesting'}
                onClick={geo.request}
              >
                <LocateFixed className="size-3.5" aria-hidden="true" />
                Use my location
              </Button>
            )}
          </div>
        </div>

        {geo.message ? (
          <p className="text-xs leading-relaxed text-ink-600 lg:col-span-2" role="status">
            {geo.message}
          </p>
        ) : null}

        {filters.sort === 'distance' && !geo.coordinates && geo.status !== 'requesting' ? (
          <p className="text-xs leading-relaxed text-warning-700 lg:col-span-2" role="status">
            Nearest-first sorting needs your location. Until you share it, laboratories stay in the
            default rating order.
          </p>
        ) : null}
      </div>

      {laboratories.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-56 w-full" />
          ))}
        </div>
      ) : laboratories.isError ? (
        <ErrorState
          title="We could not load the directory"
          description="The request failed. Your filters are still here; retry when the connection is back."
          onRetry={() => void laboratories.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={isFiltered ? 'No laboratory matches these filters' : 'No laboratories listed yet'}
          description={
            isFiltered
              ? 'Try a wider area, clear the home-collection filter, or reset the search.'
              : 'Verified partner laboratories will appear here as they are approved.'
          }
        />
      ) : (
        <section aria-labelledby="laboratory-results-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="laboratory-results-heading" className="text-lg font-semibold text-ink-900">
              {filters.q ? `Results for “${filters.q}”` : 'Verified laboratories'}
            </h2>
            <p className="text-sm text-ink-500" aria-live="polite">
              {total} {total === 1 ? 'laboratory' : 'laboratories'}
            </p>
          </div>

          <ul className="grid gap-4 md:grid-cols-2">
            {items.map((laboratory) => (
              <LaboratoryCard
                key={laboratory.id}
                laboratory={laboratory}
                showDistance={Boolean(geo.coordinates)}
              />
            ))}
          </ul>

          {laboratories.hasNextPage ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => void laboratories.fetchNextPage()}
                disabled={laboratories.isFetchingNextPage}
                className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-800 transition-colors hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {laboratories.isFetchingNextPage ? 'Loading…' : 'Show more laboratories'}
              </button>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
