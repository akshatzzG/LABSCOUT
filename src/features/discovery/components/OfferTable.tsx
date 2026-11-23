import { BadgeCheck, CalendarPlus, Clock, MapPin, Star, Truck } from 'lucide-react';
import { Link } from 'react-router';

import { Badge, ButtonLink } from '@/components/ui';
import { formatDistance, formatPaise } from '@/lib/format';
import type { TestOffer } from '@/shared/types/database';

type OfferTableProps = {
  testName: string;
  offers: TestOffer[];
  showDistance: boolean;
};

function lowestPrice(offers: TestOffer[]): number {
  return offers.reduce((min, offer) => Math.min(min, offer.price_paise), Number.POSITIVE_INFINITY);
}

function discountPercent(offer: TestOffer): number | null {
  if (!offer.list_price_paise || offer.list_price_paise <= offer.price_paise) return null;
  return Math.round((1 - offer.price_paise / offer.list_price_paise) * 100);
}

function Price({ offer }: { offer: TestOffer }) {
  const discount = discountPercent(offer);

  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className="text-base font-semibold tabular-nums text-ink-900">
        {formatPaise(offer.price_paise)}
      </span>
      {offer.list_price_paise && offer.list_price_paise > offer.price_paise ? (
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
          <del className="tabular-nums">{formatPaise(offer.list_price_paise)}</del>
          {discount ? <span className="text-success-700">{discount}% below list</span> : null}
        </span>
      ) : null}
    </div>
  );
}

function Rating({ offer }: { offer: TestOffer }) {
  if (offer.rating_count === 0) {
    return <span className="text-xs text-ink-400">No ratings yet</span>;
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-600">
      <Star className="size-3.5 fill-warning-500 text-warning-500" aria-hidden="true" />
      <span className="font-medium tabular-nums text-ink-800">{offer.rating_avg.toFixed(1)}</span>
      <span className="text-ink-500">({offer.rating_count})</span>
    </span>
  );
}

/**
 * Price comparison for one canonical test.
 *
 * A table on wide screens and stacked cards on small ones. Both render the same
 * server-sorted array, so the order and the paise amounts cannot drift between
 * the two presentations.
 */
export function OfferTable({ testName, offers, showDistance }: OfferTableProps) {
  const minimum = lowestPrice(offers);

  return (
    <div>
      <div className="hidden overflow-x-auto rounded-card border border-ink-200 bg-surface md:block">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <caption className="sr-only">Laboratory price comparison for {testName}</caption>
          <thead>
            <tr className="border-b border-ink-200 bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
              <th scope="col" className="px-4 py-3 font-medium">
                Laboratory
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Area
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Price
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Report
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Home collection
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-200">
            {offers.map((offer) => (
              <tr key={offer.offer_id} className="align-top">
                <td className="px-4 py-4">
                  <div className="flex flex-col gap-1">
                    <Link
                      to={`/laboratories/${offer.laboratory_slug}`}
                      className="font-medium text-ink-900 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                    >
                      {offer.laboratory_name}
                    </Link>
                    <Rating offer={offer} />
                  </div>
                </td>
                <td className="px-4 py-4 text-ink-600">
                  <span className="flex items-start gap-1.5">
                    <MapPin
                      className="mt-0.5 size-3.5 shrink-0 text-brand-700"
                      aria-hidden="true"
                    />
                    <span>
                      {offer.locality ?? 'Indore'}
                      {showDistance && offer.distance_km !== null ? (
                        <span className="block text-xs text-ink-500">
                          {formatDistance(offer.distance_km)} away
                        </span>
                      ) : null}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <Price offer={offer} />
                    {offer.price_paise === minimum ? <Badge tone="success">Lowest</Badge> : null}
                  </div>
                </td>
                <td className="px-4 py-4 text-ink-600">
                  {offer.report_tat_hours ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-3.5" aria-hidden="true" />~{offer.report_tat_hours}h
                    </span>
                  ) : (
                    <span className="text-ink-400">—</span>
                  )}
                </td>
                <td className="px-4 py-4">
                  {offer.home_collection_available ? (
                    <Badge tone="info">
                      <Truck className="size-3.5" aria-hidden="true" />
                      Available
                    </Badge>
                  ) : (
                    <span className="text-xs text-ink-500">Walk-in only</span>
                  )}
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-col items-end gap-2">
                    <ButtonLink
                      to={`/book/${offer.laboratory_id}?test=${encodeURIComponent(offer.diagnostic_test_id)}`}
                      size="sm"
                    >
                      <CalendarPlus className="size-3.5" aria-hidden="true" />
                      Book this test
                    </ButtonLink>
                    <Link
                      to={`/laboratories/${offer.laboratory_slug}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-600 underline-offset-4 hover:underline"
                    >
                      <BadgeCheck className="size-3.5 text-brand-700" aria-hidden="true" />
                      View laboratory
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {offers.map((offer) => (
          <li
            key={offer.offer_id}
            className="flex flex-col gap-3 rounded-card border border-ink-200 bg-surface p-4 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <Link
                  to={`/laboratories/${offer.laboratory_slug}`}
                  className="font-semibold text-ink-900 underline-offset-4 hover:underline"
                >
                  {offer.laboratory_name}
                </Link>
                <Rating offer={offer} />
              </div>
              {offer.price_paise === minimum ? <Badge tone="success">Lowest</Badge> : null}
            </div>

            <Price offer={offer} />

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-ink-600">
              <div>
                <dt className="text-ink-500">Area</dt>
                <dd>
                  {offer.locality ?? 'Indore'}
                  {showDistance && offer.distance_km !== null
                    ? ` · ${formatDistance(offer.distance_km)}`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-ink-500">Report</dt>
                <dd>{offer.report_tat_hours ? `~${offer.report_tat_hours}h` : '—'}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Home collection</dt>
                <dd>{offer.home_collection_available ? 'Available' : 'Walk-in only'}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-4">
              <ButtonLink
                to={`/book/${offer.laboratory_id}?test=${encodeURIComponent(offer.diagnostic_test_id)}`}
                size="sm"
              >
                <CalendarPlus className="size-3.5" aria-hidden="true" />
                Book this test
              </ButtonLink>
              <Link
                to={`/laboratories/${offer.laboratory_slug}`}
                className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
              >
                View laboratory
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
