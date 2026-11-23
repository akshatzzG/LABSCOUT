import { LocateFixed, RotateCcw } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import { Button, Input } from '@/components/ui';

import {
  OFFER_SORT_LABELS,
  OFFER_SORTS,
  type DiscoveryFilters,
  type OfferSort,
} from '../searchParams';
import type { LocationStatus } from '../useGeolocation';

type OfferFiltersProps = {
  filters: DiscoveryFilters;
  resultCount: number | null;
  hasCoordinates: boolean;
  locationStatus: LocationStatus;
  locationMessage: string | null;
  onChange: (patch: Partial<DiscoveryFilters>) => void;
  onReset: () => void;
  onRequestLocation: () => void;
  onClearLocation: () => void;
};

export function OfferFilters({
  filters,
  resultCount,
  hasCoordinates,
  locationStatus,
  locationMessage,
  onChange,
  onReset,
  onRequestLocation,
  onClearLocation,
}: OfferFiltersProps) {
  const id = useId();
  const [locality, setLocality] = useState(filters.locality);
  const [minPrice, setMinPrice] = useState(filters.minPrice);
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice);

  useEffect(() => {
    setLocality(filters.locality);
    setMinPrice(filters.minPrice);
    setMaxPrice(filters.maxPrice);
  }, [filters.locality, filters.minPrice, filters.maxPrice]);

  const isFiltered =
    Boolean(filters.q || filters.locality || filters.minPrice || filters.maxPrice) ||
    filters.homeCollection ||
    filters.sort !== 'price_asc';

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="rounded-card border border-ink-200 bg-surface p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-heading`} className="text-sm font-semibold text-ink-900">
          Filter and sort
        </h2>
        {resultCount !== null ? (
          <p className="text-xs text-ink-500" aria-live="polite">
            {resultCount} {resultCount === 1 ? 'price' : 'prices'}
          </p>
        ) : null}
      </div>

      <form
        className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          onChange({ locality, minPrice, maxPrice });
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-locality`} className="text-xs font-medium text-ink-700">
            Area or pincode
          </label>
          <Input
            id={`${id}-locality`}
            value={locality}
            placeholder="Vijay Nagar or 452010"
            onChange={(event) => setLocality(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-min`} className="text-xs font-medium text-ink-700">
            Min price (₹)
          </label>
          <Input
            id={`${id}-min`}
            inputMode="decimal"
            value={minPrice}
            placeholder="e.g. 300"
            onChange={(event) => setMinPrice(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-max`} className="text-xs font-medium text-ink-700">
            Max price (₹)
          </label>
          <Input
            id={`${id}-max`}
            inputMode="decimal"
            value={maxPrice}
            placeholder="e.g. 800"
            onChange={(event) => setMaxPrice(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-sort`} className="text-xs font-medium text-ink-700">
            Sort by
          </label>
          <select
            id={`${id}-sort`}
            value={filters.sort}
            onChange={(event) => onChange({ sort: event.target.value as OfferSort })}
            className="h-11 w-full rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900 shadow-xs focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
          >
            {OFFER_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {OFFER_SORT_LABELS[sort]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
          <label className="inline-flex items-center gap-2 text-sm text-ink-700">
            <input
              type="checkbox"
              checked={filters.homeCollection}
              onChange={(event) => onChange({ homeCollection: event.target.checked })}
              className="size-4 rounded border-ink-300 text-brand-700 focus:ring-brand-600/30"
            />
            Home collection only
          </label>

          <Button type="submit" size="sm" variant="secondary">
            Apply
          </Button>

          {isFiltered ? (
            <Button type="button" size="sm" variant="ghost" onClick={onReset}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {hasCoordinates ? (
              <>
                <span className="text-xs text-success-700">Location on for distance</span>
                <Button type="button" size="sm" variant="ghost" onClick={onClearLocation}>
                  Clear location
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                isLoading={locationStatus === 'requesting'}
                onClick={onRequestLocation}
              >
                <LocateFixed className="size-3.5" aria-hidden="true" />
                Use my location
              </Button>
            )}
          </div>
        </div>
      </form>

      {locationMessage ? (
        <p className="mt-3 text-xs leading-relaxed text-ink-600" role="status">
          {locationMessage}
        </p>
      ) : null}

      {filters.sort === 'distance' && !hasCoordinates && locationStatus !== 'requesting' ? (
        <p className="mt-3 text-xs leading-relaxed text-warning-700" role="status">
          Nearest-first sorting needs your location. Until you share it, prices stay in the default
          order.
        </p>
      ) : null}
    </section>
  );
}
