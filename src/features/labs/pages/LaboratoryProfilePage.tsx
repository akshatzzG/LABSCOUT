import { Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { Badge, ErrorState, Skeleton } from '@/components/ui';
import { formatPaise, formatSlot } from '@/lib/format';

import { WEEKDAYS } from '../schemas';
import { usePublicLaboratory } from '../hooks';

const ORDERED_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

export function LaboratoryProfilePage() {
  const { slug } = useParams();
  const laboratory = usePublicLaboratory(slug);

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

  const { laboratory: lab, address, hours } = laboratory.data;
  const hoursByDay = new Map(hours.map((row) => [row.day_of_week, row]));
  const hasHours = hours.length > 0;

  return (
    <div className="bg-canvas">
      <div className="border-b border-ink-200 bg-surface">
        <div className="container-page flex flex-col gap-3 py-10">
          <Link to="/laboratories" className="text-xs font-medium text-ink-500 hover:text-ink-800">
            ← All laboratories
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-ink-900">{lab.name}</h1>
            <Badge tone="success">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Verified
            </Badge>
            {lab.nabl_accredited ? <Badge tone="info">NABL accredited</Badge> : null}
          </div>

          {address ? (
            <p className="flex items-start gap-1.5 text-sm text-ink-600">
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
        </div>
      </div>

      <div className="container-page grid gap-4 py-8 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="flex flex-col gap-4">
          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">About</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
              {lab.description ?? 'This laboratory has not written a description yet.'}
            </p>

            {lab.established_year ? (
              <p className="mt-3 text-xs text-ink-500">Established {lab.established_year}</p>
            ) : null}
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
        </div>

        <div className="flex flex-col gap-4">
          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Contact</h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              <li>
                <a
                  href={`tel:${lab.phone}`}
                  className="flex items-center gap-2 text-brand-700 underline-offset-4 hover:underline"
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {lab.phone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${lab.email}`}
                  className="flex items-center gap-2 break-all text-brand-700 underline-offset-4 hover:underline"
                >
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  {lab.email}
                </a>
              </li>
              {lab.website ? (
                <li>
                  <a
                    href={lab.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="break-all text-brand-700 underline-offset-4 hover:underline"
                  >
                    {lab.website}
                  </a>
                </li>
              ) : null}
            </ul>
          </section>

          <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Home collection</h2>
            {lab.home_collection_available ? (
              <div className="mt-2 flex flex-col gap-1 text-sm text-ink-700">
                <p>This laboratory collects samples from patients&apos; homes.</p>
                {lab.home_collection_fee_paise > 0 ? (
                  <p className="text-xs text-ink-500">
                    Visit fee {formatPaise(lab.home_collection_fee_paise)}.
                  </p>
                ) : null}
                {lab.home_collection_radius_km ? (
                  <p className="text-xs text-ink-500">
                    Within {lab.home_collection_radius_km} km of the laboratory.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-600">
                This laboratory does not currently offer home collection.
              </p>
            )}
          </section>

          <p className="rounded-lg border border-ink-200 bg-ink-50 p-3 text-xs leading-relaxed text-ink-500">
            Test catalogues and booking open in a later release. LabScout does not interpret reports
            or provide medical advice.
          </p>
        </div>
      </div>
    </div>
  );
}
