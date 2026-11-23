import { CalendarClock, CalendarPlus, Clock, FlaskConical, MapPin, Utensils } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router';

import { Badge, ButtonLink, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { OfferFilters } from '../components/OfferFilters';
import { OfferTable } from '../components/OfferTable';
import { useInfiniteTestOffers, useTestDetail } from '../hooks';
import {
  EMPTY_FILTERS,
  parseDiscoveryFilters,
  priceBoundaryPaise,
  toDiscoveryParams,
} from '../searchParams';
import { useGeolocation } from '../useGeolocation';

export function TestDetailPage() {
  const { slug } = useParams();
  const testQuery = useTestDetail(slug);
  const [params, setParams] = useSearchParams();
  const filters = parseDiscoveryFilters(params);
  const geo = useGeolocation();

  const offersQuery = useInfiniteTestOffers(
    {
      testId: testQuery.data?.test.id,
      locality: filters.locality || undefined,
      minPricePaise: priceBoundaryPaise(filters.minPrice),
      maxPricePaise: priceBoundaryPaise(filters.maxPrice),
      homeCollection: filters.homeCollection,
      sort: filters.sort,
      lat: geo.coordinates?.lat ?? null,
      lng: geo.coordinates?.lng ?? null,
    },
    { enabled: Boolean(testQuery.data) },
  );

  const offers = (offersQuery.data?.pages ?? []).flat();
  const total = offersQuery.data?.pages[0]?.[0]?.total_count ?? 0;
  const test = testQuery.data?.test;
  const categoryName = testQuery.data?.categoryName;
  const lowestPrice = offers.reduce(
    (min, offer) => Math.min(min, offer.price_paise),
    Number.POSITIVE_INFINITY,
  );

  usePageMeta({
    title: test ? `${test.name} price in Indore` : 'Test price comparison',
    description: test
      ? `Compare ${test.name} prices from verified Indore laboratories. See published prices, reports turnaround and home-collection availability.`
      : 'Compare published diagnostic test prices from verified Indore laboratories.',
    canonicalPath: slug ? `/tests/${slug}` : '/tests',
    noindex: Boolean(
      filters.locality || filters.minPrice || filters.maxPrice || filters.homeCollection,
    ),
    jsonLd: test
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'MedicalTest',
            name: test.name,
            alternateName: test.short_name ?? undefined,
            description: test.description ?? undefined,
            ...(categoryName ? { relevantSpecialty: categoryName } : {}),
            ...(Number.isFinite(lowestPrice)
              ? {
                  offers: {
                    '@type': 'AggregateOffer',
                    priceCurrency: 'INR',
                    lowPrice: lowestPrice / 100,
                    offerCount: total,
                    availability: 'https://schema.org/InStock',
                  },
                }
              : {}),
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: `${window.location.origin}/`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Tests',
                item: `${window.location.origin}/tests`,
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: test.name,
                item: `${window.location.origin}/tests/${test.slug}`,
              },
            ],
          },
        ]
      : undefined,
  });

  function update(patch: Partial<typeof filters>) {
    const next = { ...filters, ...patch, q: '' };
    setParams(toDiscoveryParams(next), { replace: true });
  }

  function reset() {
    setParams(toDiscoveryParams({ ...EMPTY_FILTERS, q: '' }), { replace: true });
  }

  if (testQuery.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (testQuery.isError || !test || !categoryName) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="This test is not available"
          description="It may have been deactivated, or the link may be wrong. Browse the test directory for an active test."
          onRetry={() => void testQuery.refetch()}
        />
        <p className="mt-4 text-center">
          <Link
            to="/tests"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Browse diagnostic tests
          </Link>
        </p>
      </div>
    );
  }

  const latestUpdate = offers
    .map((offer) => offer.price_updated_at)
    .filter(Boolean)
    .sort()
    .at(-1);

  return (
    <div className="bg-canvas">
      <div className="border-b border-ink-200 bg-surface">
        <div className="container-page flex flex-col gap-4 py-8 sm:py-10">
          <nav aria-label="Breadcrumb" className="text-xs text-ink-500">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link to="/" className="hover:text-ink-800">
                  Home
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link to="/tests" className="hover:text-ink-800">
                  Tests
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-ink-700">
                {test.name}
              </li>
            </ol>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">{categoryName}</Badge>
            {test.fasting_required ? <Badge tone="warning">Fasting required</Badge> : null}
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
              {test.name}
            </h1>
            {test.short_name ? (
              <p className="text-sm text-ink-500">Also known as {test.short_name}</p>
            ) : null}
          </div>

          <p className="max-w-2xl text-sm leading-relaxed text-ink-600">
            {test.description ??
              'This laboratory test is listed in the LabScout canonical catalogue. The performing laboratory publishes the price and report time shown below.'}
          </p>

          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-600">
            {test.sample_type ? (
              <div className="flex items-center gap-1.5">
                <FlaskConical className="size-3.5 text-brand-700" aria-hidden="true" />
                <dt className="text-ink-500">Sample</dt>
                <dd className="capitalize">{test.sample_type}</dd>
              </div>
            ) : null}
            {test.fasting_required ? (
              <div className="flex items-center gap-1.5">
                <Utensils className="size-3.5 text-brand-700" aria-hidden="true" />
                <dt className="text-ink-500">Preparation</dt>
                <dd>
                  {test.fasting_hours ? `Fast ${test.fasting_hours} hours` : 'Fasting required'}
                </dd>
              </div>
            ) : null}
            {test.report_tat_hours ? (
              <div className="flex items-center gap-1.5">
                <Clock className="size-3.5 text-brand-700" aria-hidden="true" />
                <dt className="text-ink-500">Typical report</dt>
                <dd>~{test.report_tat_hours} hours</dd>
              </div>
            ) : null}
            {test.container ? (
              <div className="flex items-center gap-1.5">
                <dt className="text-ink-500">Container</dt>
                <dd>{test.container}</dd>
              </div>
            ) : null}
          </dl>

          {test.aliases.length > 0 ? (
            <p className="text-xs text-ink-500">
              Also requested as: {test.aliases.slice(0, 6).join(', ')}
            </p>
          ) : null}
        </div>
      </div>

      <div className="container-page flex flex-col gap-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-ink-900">
              Compare published prices
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              {total > 0
                ? `${total} verified ${total === 1 ? 'laboratory publishes' : 'laboratories publish'} a price for this test.`
                : 'No verified laboratory currently publishes a price for this test.'}
            </p>
          </div>
          {latestUpdate ? (
            <p className="text-xs text-ink-500">
              Latest price update {formatDateIST(latestUpdate)}
            </p>
          ) : null}
        </div>

        <OfferFilters
          filters={filters}
          resultCount={total}
          hasCoordinates={Boolean(geo.coordinates)}
          locationStatus={geo.status}
          locationMessage={geo.message}
          onChange={update}
          onReset={reset}
          onRequestLocation={geo.request}
          onClearLocation={geo.clear}
        />

        {offersQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : offersQuery.isError ? (
          <ErrorState
            title="We could not load the price comparison"
            description="The request failed. Your filters are still here; retry when the connection is back."
            onRetry={() => void offersQuery.refetch()}
          />
        ) : offers.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="No laboratory matches these filters"
            description="Try a wider price range, another area, or clear the filters to see every published price."
          />
        ) : (
          <>
            <OfferTable
              testName={test.name}
              offers={offers}
              showDistance={Boolean(geo.coordinates)}
            />

            {offersQuery.hasNextPage ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => void offersQuery.fetchNextPage()}
                  disabled={offersQuery.isFetchingNextPage}
                  className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-800 transition-colors hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {offersQuery.isFetchingNextPage ? 'Loading…' : 'Show more prices'}
                </button>
              </div>
            ) : null}
          </>
        )}

        <section className="flex flex-col gap-3 rounded-card border border-brand-100 bg-brand-50 p-4 text-sm leading-relaxed text-brand-900">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarClock className="size-4" aria-hidden="true" />
            Booking is open
          </h2>
          <p>
            Choose “Book this test” on a laboratory above to send a booking request. The laboratory
            confirms or rejects it; the total is recalculated from its published price when you
            submit. LabScout does not collect payment in this release.
          </p>
          {offers[0] ? (
            <ButtonLink
              to={`/book/${offers[0].laboratory_id}?test=${encodeURIComponent(offers[0].diagnostic_test_id)}`}
              size="sm"
              className="w-fit"
            >
              <CalendarPlus className="size-3.5" aria-hidden="true" />
              Book with {offers[0].laboratory_name}
            </ButtonLink>
          ) : null}
        </section>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-500">
          <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Distance is calculated from the location you choose to share, straight-line between the
          laboratory and you. It is not a travel route.
        </p>
      </div>
    </div>
  );
}
