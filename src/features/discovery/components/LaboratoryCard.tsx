import { ArrowRight, MapPin, ShieldCheck, Star, Truck } from 'lucide-react';
import { Link } from 'react-router';

import { Badge } from '@/components/ui';
import { formatDistance, formatPaise } from '@/lib/format';
import type { LaboratorySearchResult } from '@/shared/types/database';

type LaboratoryCardProps = {
  laboratory: LaboratorySearchResult;
  showDistance: boolean;
};

export function LaboratoryCard({ laboratory, showDistance }: LaboratoryCardProps) {
  return (
    <li className="flex h-full flex-col gap-3 rounded-card border border-ink-200 bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-semibold leading-snug text-ink-900">
          <Link
            to={`/laboratories/${laboratory.slug}`}
            className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-600">
        {laboratory.locality ? (
          <span className="flex items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0 text-brand-700" aria-hidden="true" />
            {laboratory.locality}
            {laboratory.pincode ? ` · ${laboratory.pincode}` : ''}
            {showDistance && laboratory.distance_km !== null
              ? ` · ${formatDistance(laboratory.distance_km)} away`
              : ''}
          </span>
        ) : null}
        {laboratory.rating_count > 0 ? (
          <span className="flex items-center gap-1">
            <Star className="size-3.5 fill-warning-500 text-warning-500" aria-hidden="true" />
            <span className="font-medium tabular-nums text-ink-800">
              {laboratory.rating_avg.toFixed(1)}
            </span>
            <span className="text-ink-500">({laboratory.rating_count})</span>
          </span>
        ) : null}
      </div>

      <p className="line-clamp-3 text-sm leading-relaxed text-ink-600">
        {laboratory.description ?? 'No description provided.'}
      </p>

      <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-ink-100 pt-3 text-xs">
        <div>
          <dt className="text-ink-500">Listed tests</dt>
          <dd className="font-medium tabular-nums text-ink-900">{laboratory.test_count}</dd>
        </div>
        <div>
          <dt className="text-ink-500">Lowest listed price</dt>
          <dd className="font-medium tabular-nums text-ink-900">
            {laboratory.min_price_paise === null ? '—' : formatPaise(laboratory.min_price_paise)}
          </dd>
        </div>
      </dl>

      {laboratory.home_collection_available ? (
        <p className="flex items-center gap-1.5 text-xs text-ink-500">
          <Truck className="size-3.5 text-brand-700" aria-hidden="true" />
          Home collection available
          {laboratory.home_collection_fee_paise > 0
            ? ` · ${formatPaise(laboratory.home_collection_fee_paise)} visit fee`
            : ''}
        </p>
      ) : null}

      <Link
        to={`/laboratories/${laboratory.slug}`}
        className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
      >
        View laboratory
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </li>
  );
}
