import { ArrowRight, Clock, FlaskConical, Utensils } from 'lucide-react';
import { Link } from 'react-router';

import { Badge } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import type { PublicTestSummary } from '@/shared/types/database';

type TestSummaryCardProps = {
  test: PublicTestSummary;
};

function priceRange(test: PublicTestSummary): string {
  if (test.min_price_paise === test.max_price_paise) {
    return formatPaise(test.min_price_paise);
  }

  return `${formatPaise(test.min_price_paise)} – ${formatPaise(test.max_price_paise)}`;
}

export function TestSummaryCard({ test }: TestSummaryCardProps) {
  return (
    <li className="flex h-full flex-col gap-3 rounded-card border border-ink-200 bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Badge tone="brand">{test.category_name}</Badge>
        <span className="text-xs font-medium text-ink-500">
          {test.laboratory_count} {test.laboratory_count === 1 ? 'laboratory' : 'laboratories'}
        </span>
      </div>

      <div>
        <h2 className="text-lg font-semibold leading-snug text-ink-900">
          <Link
            to={`/tests/${test.test_slug}`}
            className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            {test.test_name}
          </Link>
        </h2>
        {test.short_name ? <p className="mt-0.5 text-xs text-ink-500">{test.short_name}</p> : null}
      </div>

      <p className="text-sm text-ink-600">
        <span className="font-semibold tabular-nums text-ink-900">{priceRange(test)}</span>
        <span className="text-ink-500"> across listed laboratories</span>
      </p>

      <dl className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
        {test.sample_type ? (
          <div className="flex items-center gap-1.5">
            <FlaskConical className="size-3.5" aria-hidden="true" />
            <dt className="sr-only">Sample</dt>
            <dd className="capitalize">{test.sample_type}</dd>
          </div>
        ) : null}
        {test.fasting_required ? (
          <div className="flex items-center gap-1.5">
            <Utensils className="size-3.5" aria-hidden="true" />
            <dt className="sr-only">Preparation</dt>
            <dd>Fasting required</dd>
          </div>
        ) : null}
        {test.report_tat_hours ? (
          <div className="flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" />
            <dt className="sr-only">Report</dt>
            <dd>Report in ~{test.report_tat_hours}h</dd>
          </div>
        ) : null}
      </dl>

      <Link
        to={`/tests/${test.test_slug}`}
        className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        Compare prices
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </li>
  );
}
