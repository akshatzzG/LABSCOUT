import {
  CalendarPlus,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { Link, useParams } from 'react-router';

import { Badge, ButtonLink, ErrorState, Skeleton } from '@/components/ui';
import { formatDateIST, formatPaise, formatSlot } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';
import { StarRating } from '@/features/engagement/components/StarRating';
import { usePublicLabReviews } from '@/features/engagement/hooks';

import { usePublicLabCatalogue, usePublicLabPackages } from '@/features/discovery/hooks';

import { WEEKDAYS } from '../schemas';
import { usePublicLaboratory } from '../hooks';

const ORDERED_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
const SCHEMA_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function LaboratoryProfilePage() {
  const { slug } = useParams();
  const laboratory = usePublicLaboratory(slug);
  const lab = laboratory.data?.laboratory;
  const catalogue = usePublicLabCatalogue(lab?.id);
  const packages = usePublicLabPackages(lab?.id);
  const reviews = usePublicLabReviews(lab?.id);

  const offers = catalogue.data ?? [];
  const catalogueById = new Map(offers.map((offer) => [offer.diagnostic_test_id, offer]));
  const address = laboratory.data?.address ?? null;
  const hours = laboratory.data?.hours ?? [];
  const hoursByDay = new Map(hours.map((row) => [row.day_of_week, row]));

  const mapUrl = address
    ? address.latitude !== null && address.longitude !== null
      ? `https://www.google.com/maps/search/?api=1&query=${address.latitude},${address.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          [address.line1, address.locality, address.city, address.pincode]
            .filter(Boolean)
            .join(', '),
        )}`
    : null;

  usePageMeta({
    title: lab ? `${lab.name} — laboratory in Indore` : 'Laboratory profile',
    description: lab
      ? `${lab.name} is a verified laboratory in ${address?.locality ?? 'Indore'}. See opening hours, offered test prices, packages and home-collection details.`
      : 'Verified laboratory profile, opening hours, offered tests, prices and packages.',
    canonicalPath: slug ? `/laboratories/${slug}` : '/laboratories',
    jsonLd: lab
      ? {
          '@context': 'https://schema.org',
          '@type': 'MedicalBusiness',
          name: lab.name,
          url: `${window.location.origin}/laboratories/${lab.slug}`,
          telephone: lab.phone,
          email: lab.email,
          ...(lab.description ? { description: lab.description } : {}),
          ...(address
            ? {
                address: {
                  '@type': 'PostalAddress',
                  streetAddress: [address.line1, address.line2].filter(Boolean).join(', '),
                  addressLocality: address.city,
                  addressRegion: address.state,
                  postalCode: address.pincode,
                  addressCountry: 'IN',
                },
                ...(address.latitude !== null && address.longitude !== null
                  ? {
                      geo: {
                        '@type': 'GeoCoordinates',
                        latitude: address.latitude,
                        longitude: address.longitude,
                      },
                    }
                  : {}),
              }
            : {}),
          ...(lab.rating_count > 0
            ? {
                aggregateRating: {
                  '@type': 'AggregateRating',
                  ratingValue: lab.rating_avg,
                  ratingCount: lab.rating_count,
                },
              }
            : {}),
          ...(hours.length > 0
            ? {
                openingHoursSpecification: hours
                  .filter(
                    (row) => !row.is_closed && row.opens_at !== null && row.closes_at !== null,
                  )
                  .map((row) => ({
                    '@type': 'OpeningHoursSpecification',
                    dayOfWeek: `https://schema.org/${SCHEMA_DAYS[row.day_of_week]}`,
                    opens: row.opens_at,
                    closes: row.closes_at,
                  })),
              }
            : {}),
          ...(offers.length > 0
            ? {
                makesOffer: offers.slice(0, 20).map((offer) => ({
                  '@type': 'Offer',
                  priceCurrency: 'INR',
                  price: offer.price_paise / 100,
                  itemOffered: {
                    '@type': 'MedicalTest',
                    name: offer.test_name,
                    url: `${window.location.origin}/tests/${offer.test_slug}`,
                  },
                })),
              }
            : {}),
        }
      : undefined,
  });

  if (laboratory.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (laboratory.isError || !laboratory.data) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="This laboratory is not available"
          description="It may have been suspended or archived, or the link may be wrong. Only verified laboratories are listed publicly."
          onRetry={() => void laboratory.refetch()}
        />
        <p className="mt-4 text-center">
          <Link
            to="/laboratories"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Browse listed laboratories
          </Link>
        </p>
      </div>
    );
  }

  const { laboratory: profile } = laboratory.data;
  const hasHours = hours.length > 0;

  return (
    <div className="bg-canvas">
      <div className="border-b border-ink-200 bg-surface">
        <div className="container-page flex flex-col gap-3 py-10">
          <Link to="/laboratories" className="text-xs font-medium text-ink-500 hover:text-ink-800">
            ← All laboratories
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-ink-900">{profile.name}</h1>
            <Badge tone="success">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Verified
            </Badge>
            {profile.nabl_accredited ? <Badge tone="info">NABL accredited</Badge> : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-600">
            {address ? (
              <p className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
                {[
                  address.line1,
                  address.line2,
                  address.locality,
                  address.city,
                  address.state,
                  address.pincode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            ) : null}

            {mapUrl ? (
              <a
                href={mapUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 underline-offset-4 hover:underline"
              >
                Open in Maps
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}

            {profile.rating_count > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs text-ink-600">
                <Star className="size-3.5 fill-warning-500 text-warning-500" aria-hidden="true" />
                <span className="font-medium tabular-nums text-ink-800">
                  {profile.rating_avg.toFixed(1)}
                </span>
                <span className="text-ink-500">({profile.rating_count} ratings)</span>
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="container-page grid gap-4 py-8 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="flex flex-col gap-4">
          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">About</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
              {profile.description ?? 'This laboratory has not written a description yet.'}
            </p>

            {profile.established_year ? (
              <p className="mt-3 text-xs text-ink-500">Established {profile.established_year}</p>
            ) : null}
          </section>

          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-900">Offered tests and prices</h2>
              {offers.length > 0 ? (
                <p className="text-xs text-ink-500">{offers.length} listed</p>
              ) : null}
            </div>

            {catalogue.isLoading ? (
              <Skeleton className="mt-3 h-40 w-full" />
            ) : catalogue.isError ? (
              <ErrorState
                title="The price list could not load"
                description="Retry to see this laboratory's published tests."
                onRetry={() => void catalogue.refetch()}
              />
            ) : offers.length === 0 ? (
              <p className="mt-2 text-sm text-ink-600">
                This laboratory has not published any available test prices yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
                  <caption className="sr-only">
                    Tests and published prices at {profile.name}
                  </caption>
                  <thead>
                    <tr className="border-b border-ink-200 text-xs uppercase tracking-wide text-ink-500">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Test
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Price
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Report
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        Home collection
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Book
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {offers.map((offer) => (
                      <tr key={offer.offer_id} className="align-top">
                        <td className="py-3 pr-3">
                          <Link
                            to={`/tests/${offer.test_slug}`}
                            className="font-medium text-ink-900 underline-offset-4 hover:underline"
                          >
                            {offer.test_name}
                          </Link>
                          <span className="mt-0.5 block text-xs text-ink-500">
                            {offer.category_name}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span className="font-semibold tabular-nums text-ink-900">
                            {formatPaise(offer.price_paise)}
                          </span>
                          {offer.list_price_paise && offer.list_price_paise > offer.price_paise ? (
                            <del className="mt-0.5 block text-xs tabular-nums text-ink-500">
                              {formatPaise(offer.list_price_paise)}
                            </del>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-ink-600">
                          {offer.report_tat_hours ? `~${offer.report_tat_hours}h` : '—'}
                        </td>
                        <td className="py-3 text-ink-600">
                          {offer.home_collection_available ? 'Available' : 'Walk-in only'}
                        </td>
                        <td className="py-3 text-right">
                          <ButtonLink
                            to={`/book/${profile.id}?test=${encodeURIComponent(offer.diagnostic_test_id)}`}
                            size="sm"
                          >
                            <CalendarPlus className="size-3.5" aria-hidden="true" />
                            Book
                          </ButtonLink>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Package className="size-4 text-brand-700" aria-hidden="true" />
              Packages
            </h2>

            {packages.isLoading ? (
              <Skeleton className="mt-3 h-32 w-full" />
            ) : packages.isError ? (
              <ErrorState
                title="Packages could not load"
                description="Retry to see this laboratory's active packages."
                onRetry={() => void packages.refetch()}
              />
            ) : (packages.data ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-ink-600">
                This laboratory has not published any active packages.
              </p>
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {(packages.data ?? []).map(({ package: pack, testIds }) => {
                  const itemNames = testIds
                    .map((testId) => catalogueById.get(testId)?.test_name)
                    .filter((name): name is string => Boolean(name));
                  const itemisedTotal = testIds.reduce(
                    (sum, testId) => sum + (catalogueById.get(testId)?.price_paise ?? 0),
                    0,
                  );
                  const savings =
                    pack.list_price_paise && pack.list_price_paise > pack.price_paise
                      ? pack.list_price_paise - pack.price_paise
                      : null;

                  return (
                    <li
                      key={pack.id}
                      className="flex flex-col gap-2 rounded-lg border border-ink-200 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-ink-900">{pack.name}</h3>
                        {savings ? <Badge tone="success">Save {formatPaise(savings)}</Badge> : null}
                      </div>
                      {pack.description ? (
                        <p className="text-xs leading-relaxed text-ink-600">{pack.description}</p>
                      ) : null}
                      <p className="text-sm">
                        <span className="font-semibold tabular-nums text-ink-900">
                          {formatPaise(pack.price_paise)}
                        </span>
                        {pack.list_price_paise && pack.list_price_paise > pack.price_paise ? (
                          <del className="ml-2 text-xs tabular-nums text-ink-500">
                            {formatPaise(pack.list_price_paise)}
                          </del>
                        ) : null}
                      </p>
                      {itemNames.length > 0 ? (
                        <p className="text-xs leading-relaxed text-ink-600">
                          {itemNames.join(' · ')}
                        </p>
                      ) : null}
                      {itemisedTotal > 0 ? (
                        <p className="text-xs text-ink-500">
                          Current itemised total {formatPaise(itemisedTotal)}
                        </p>
                      ) : null}
                      <p className="mt-auto text-xs text-ink-500">
                        {pack.home_collection_available
                          ? 'Home collection available for this package.'
                          : 'Walk-in only for this package.'}
                      </p>
                      <ButtonLink
                        to={`/book/${profile.id}?package=${encodeURIComponent(pack.id)}`}
                        size="sm"
                        className="mt-1"
                      >
                        <CalendarPlus className="size-3.5" aria-hidden="true" />
                        Book package
                      </ButtonLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Patient reviews</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-600">
              Published after a booking is completed and moderated by LabScout. Rating:{' '}
              <span className="font-medium">{lab?.rating_avg.toFixed(2) ?? '0.00'}</span> from{' '}
              {lab?.rating_count ?? 0} review{(lab?.rating_count ?? 0) === 1 ? '' : 's'}.
            </p>
            {(reviews.data ?? []).length === 0 ? (
              <p className="mt-4 text-sm text-ink-500">No published reviews yet.</p>
            ) : (
              <ul className="mt-4 flex flex-col divide-y divide-ink-100">
                {reviews.data?.map((review) => (
                  <li key={review.id} className="py-3 first:pt-0">
                    <StarRating value={review.rating} size="sm" />
                    {review.comment ? (
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                        {review.comment}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-ink-500">{formatDateIST(review.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Contact</h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              <li>
                <a
                  href={`tel:${profile.phone}`}
                  className="flex items-center gap-2 text-brand-700 underline-offset-4 hover:underline"
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {profile.phone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${profile.email}`}
                  className="flex items-center gap-2 break-all text-brand-700 underline-offset-4 hover:underline"
                >
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  {profile.email}
                </a>
              </li>
              {profile.website ? (
                <li>
                  <a
                    href={profile.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="break-all text-brand-700 underline-offset-4 hover:underline"
                  >
                    {profile.website}
                  </a>
                </li>
              ) : null}
            </ul>
          </section>

          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Clock className="size-4 text-brand-700" aria-hidden="true" />
              Opening hours
            </h2>

            {hasHours ? (
              <dl className="mt-3 divide-y divide-ink-200">
                {ORDERED_WEEKDAYS.map((dayOfWeek) => {
                  const row = hoursByDay.get(dayOfWeek);
                  const weekday = WEEKDAYS.find((day) => day.value === dayOfWeek);

                  return (
                    <div
                      key={dayOfWeek}
                      className="flex items-center justify-between gap-4 py-2 text-sm"
                    >
                      <dt className="text-ink-700">{weekday?.label}</dt>
                      <dd className="text-ink-900">
                        {!row || row.is_closed || !row.opens_at || !row.closes_at
                          ? 'Closed'
                          : `${formatSlot(row.opens_at)} – ${formatSlot(row.closes_at)}`}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-ink-600">
                Opening hours have not been published for this laboratory.
              </p>
            )}

            <p className="mt-3 text-xs text-ink-500">Times are India Standard Time.</p>
          </section>

          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <Truck className="size-4 text-brand-700" aria-hidden="true" />
              Home collection
            </h2>
            {profile.home_collection_available ? (
              <div className="mt-2 flex flex-col gap-1 text-sm text-ink-700">
                <p>This laboratory collects samples from patients&apos; homes.</p>
                {profile.home_collection_fee_paise > 0 ? (
                  <p className="text-xs text-ink-500">
                    Visit fee {formatPaise(profile.home_collection_fee_paise)}.
                  </p>
                ) : null}
                {profile.home_collection_radius_km ? (
                  <p className="text-xs text-ink-500">
                    Within {profile.home_collection_radius_km} km of the laboratory.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-600">
                This laboratory does not currently offer home collection.
              </p>
            )}
          </section>

          <p className="rounded-lg border border-brand-100 bg-brand-50 p-3 text-xs leading-relaxed text-brand-900">
            Booking requests are open. Use “Book” on a test or package, or contact the laboratory
            directly using the details above. LabScout does not collect payment or interpret
            reports.
          </p>
        </div>
      </div>
    </div>
  );
}
