import { CalendarCheck, GitCompareArrows, Search, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router';

import { Badge, buttonClasses } from '@/components/ui';
import { SearchField } from '@/features/discovery/components/SearchField';
import { usePageMeta } from '@/lib/seo';

const STEPS = [
  {
    icon: Search,
    title: 'Search a test',
    body: 'Look for a standardized test such as CBC, HbA1c or Thyroid Profile. Every laboratory prices the same test identity, so comparison is meaningful.',
  },
  {
    icon: GitCompareArrows,
    title: 'Compare laboratories',
    body: 'See price, distance, availability and home-collection support side by side. Only verified laboratories appear as verified.',
  },
  {
    icon: CalendarCheck,
    title: 'Request a booking',
    body: 'Choose a walk-in visit or home collection. The laboratory confirms the request, and you track every status change in one place.',
  },
] as const;

const EXAMPLE_QUERIES = [
  { label: 'CBC', query: 'CBC' },
  { label: 'Thyroid profile', query: 'Thyroid' },
  { label: 'Vitamin D', query: 'Vitamin D' },
  { label: 'HbA1c', query: 'HbA1c' },
] as const;

export function HomePage() {
  const navigate = useNavigate();

  usePageMeta({
    title: 'Compare diagnostic test prices in Indore',
    description:
      'Search standardized diagnostic tests, compare published prices from verified Indore laboratories, and see home-collection availability before you book.',
    canonicalPath: '/',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'LabScout',
        url: `${window.location.origin}/`,
        description:
          'Diagnostic laboratory discovery and price comparison for Indore, Madhya Pradesh.',
        areaServed: {
          '@type': 'City',
          name: 'Indore',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'LabScout',
        url: `${window.location.origin}/`,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${window.location.origin}/search?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  });

  return (
    <>
      <section className="border-b border-ink-200/70 bg-surface">
        <div className="container-page grid gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
          <div className="flex flex-col items-start gap-5">
            <Badge tone="brand">Indore · Madhya Pradesh</Badge>

            <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-ink-900 sm:text-5xl">
              Compare diagnostic test prices before you book.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">
              LabScout brings Indore&apos;s pathology laboratories into one place — standardized
              tests, transparent prices, and booking requests the laboratory confirms.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <a href="#how-it-works" className={buttonClasses({ size: 'lg' })}>
                See how it works
              </a>
              <a
                href="#for-laboratories"
                className={buttonClasses({ variant: 'secondary', size: 'lg' })}
              >
                For laboratories
              </a>
            </div>

            <p className="max-w-md text-xs leading-relaxed text-ink-500">
              Private preview. Laboratory listings appear as each laboratory completes document
              verification.
            </p>
          </div>

          <div className="rounded-card border border-ink-200 bg-canvas p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-ink-900">Find a test, then compare</p>
                <p className="mt-1 text-xs text-ink-500">
                  Live prices from verified laboratories — no example data.
                </p>
              </div>
              <Badge tone="brand">Live prices</Badge>
            </div>

            <div className="mt-5">
              <SearchField
                label="Search a diagnostic test"
                placeholder="CBC, thyroid, vitamin D…"
                hint="Spelling mistakes are tolerated."
                onSubmit={(query) => {
                  void navigate(query ? `/tests?q=${encodeURIComponent(query)}` : '/tests');
                }}
              />
            </div>

            <div className="mt-5 border-t border-ink-200 pt-4">
              <p className="text-xs font-medium text-ink-500">Common searches</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {EXAMPLE_QUERIES.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={`/tests?q=${encodeURIComponent(item.query)}`}
                      className="inline-flex rounded-full border border-ink-200 bg-surface px-3 py-1 text-xs font-medium text-ink-700 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-ink-500">
              Every price is published by a verified laboratory. LabScout does not perform tests or
              interpret reports.
            </p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-20">
        <div className="container-page">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              How LabScout works
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-600 sm:text-base">
              Diagnostic pricing in Indore is opaque. LabScout makes the same test comparable across
              laboratories, then routes your request to the laboratory you choose.
            </p>
          </div>

          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-3 rounded-card border border-ink-200 bg-surface p-6 shadow-card"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium tabular-nums text-ink-400">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-ink-900">{step.title}</h3>
                <p className="text-sm leading-relaxed text-ink-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        id="for-laboratories"
        className="scroll-mt-20 border-t border-ink-200/70 bg-surface py-16 sm:py-20"
      >
        <div className="container-page grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-start">
          <div>
            <Badge tone="info">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Verified listings
            </Badge>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
              Built for laboratories that compete on service, not on being findable.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600 sm:text-base">
              Owners publish their own catalogue and prices, receive booking requests, and confirm
              or decline them. Every listing is reviewed against submitted registration documents
              before it becomes public.
            </p>
          </div>

          <ul className="grid gap-4 text-sm text-ink-700">
            {[
              'Set your own price for each standardized test — one catalogue, no duplicate entries.',
              'Create packages from tests you already offer; the platform validates the bundle.',
              'Decide on home collection: fee, radius and daily capacity are yours.',
              'See every incoming request with the price locked at the time of booking.',
              'Staff accounts are scoped to your laboratory only.',
            ].map((item) => (
              <li key={item} className="flex gap-3 rounded-lg border border-ink-200 bg-canvas p-4">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs leading-relaxed text-ink-500 lg:col-span-2">
            Laboratory onboarding is invitation-led during the private preview. Owners can create an
            account and submit verification evidence; patient booking requests are not open yet.
          </p>
        </div>
      </section>
    </>
  );
}
