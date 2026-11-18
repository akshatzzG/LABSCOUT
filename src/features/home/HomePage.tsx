import { CalendarCheck, GitCompareArrows, Search, ShieldCheck } from 'lucide-react';

import { Badge, buttonClasses } from '@/components/ui';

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

const EXAMPLE_PRICES = [
  { lab: 'Laboratory A', distance: '1.2 km', price: '₹450' },
  { lab: 'Laboratory B', distance: '3.4 km', price: '₹520' },
  { lab: 'Laboratory C', distance: '5.1 km', price: '₹610' },
] as const;

export function HomePage() {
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
                <p className="text-sm font-semibold text-ink-900">CBC · Complete Blood Count</p>
                <p className="mt-1 text-xs text-ink-500">
                  Same standardized test, three laboratories
                </p>
              </div>
              <Badge tone="neutral">Illustrative</Badge>
            </div>

            <ul className="mt-5 divide-y divide-ink-200">
              {EXAMPLE_PRICES.map((row) => (
                <li key={row.lab} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-ink-800">{row.lab}</p>
                    <p className="text-xs text-ink-500">{row.distance} away</p>
                  </div>
                  <p className="text-base font-semibold tabular-nums text-ink-900">{row.price}</p>
                </li>
              ))}
            </ul>

            <p className="mt-4 text-xs leading-relaxed text-ink-500">
              Prices shown are examples, not real listings. Live prices come from each
              laboratory&apos;s published catalogue.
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
            Laboratory onboarding is not open yet. Accounts can be created, but the site does not
            accept laboratory registrations or patient bookings until verification is available.
          </p>
        </div>
      </section>
    </>
  );
}
