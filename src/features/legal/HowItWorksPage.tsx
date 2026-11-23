import { CalendarClock, FlaskConical, GitCompareArrows, Search, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';

import { Badge, buttonClasses } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

const STEPS = [
  {
    icon: Search,
    title: 'Search for the test',
    body: 'Start with a test name or a common abbreviation such as CBC, HbA1c or TSH. LabScout maps it to one canonical test identity, so you are comparing the same thing at every laboratory.',
  },
  {
    icon: GitCompareArrows,
    title: 'Compare published prices',
    body: 'Verified laboratories publish their own prices, report times and home-collection availability. Sort by price, rating or distance, and filter by area or budget.',
  },
  {
    icon: CalendarClock,
    title: 'Contact the laboratory',
    body: 'Booking requests are not open yet. Until they are, each laboratory profile shows the phone number and email to use directly. The laboratory confirms the final price and timing.',
  },
] as const;

export function HowItWorksPage() {
  usePageMeta({
    title: 'How LabScout works',
    description:
      'How LabScout standardizes diagnostic tests, verifies laboratories, and presents published prices so patients in Indore can compare before booking.',
    canonicalPath: '/how-it-works',
  });

  return (
    <div className="container-page max-w-3xl py-12">
      <Badge tone="brand">How it works</Badge>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
        Compare the same test, not marketing copy
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-600 sm:text-base">
        Diagnostic prices are hard to compare when every laboratory names and bundles tests
        differently. LabScout keeps one canonical catalogue, verifies the laboratories that publish
        into it, and shows the published price without hiding the laboratory behind a quote form.
      </p>

      <ol className="mt-10 flex flex-col gap-4">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="flex gap-4 rounded-card border border-ink-200 bg-surface p-5 shadow-card"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <step.icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-400">
                Step {index + 1}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-ink-900">{step.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-600">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="mt-10 border-t border-ink-200 pt-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
          <ShieldCheck className="size-5 text-brand-700" aria-hidden="true" />
          What “verified” means
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">
          A laboratory appears publicly only after the LabScout team reviews its Clinical
          Establishment registration and the identity of its owner. A suspended or archived
          laboratory disappears from the directory and from price comparisons immediately. NABL
          accreditation is shown only when the laboratory has recorded it and it has been reviewed.
        </p>
      </section>

      <section className="mt-8 border-t border-ink-200 pt-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
          <FlaskConical className="size-5 text-brand-700" aria-hidden="true" />
          What LabScout does not do
        </h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-ink-700">
          <li>We do not perform tests or issue reports. Partner laboratories do.</li>
          <li>We do not interpret results or provide medical advice.</li>
          <li>We do not fake a price when a laboratory has not published one.</li>
          <li>We do not sell a booking the laboratory cannot honour.</li>
        </ul>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/tests" className={buttonClasses({})}>
          Browse tests
        </Link>
        <Link to="/laboratories" className={buttonClasses({ variant: 'secondary' })}>
          Browse laboratories
        </Link>
      </div>
    </div>
  );
}
