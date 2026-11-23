import { Link } from 'react-router';

import { Badge, buttonClasses } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

const PRINCIPLES = [
  {
    title: 'Published prices, not estimates',
    body: 'A price shown on LabScout comes from the laboratory’s own price book. If a laboratory has not published an available price for a test, we do not invent one.',
  },
  {
    title: 'Verification before visibility',
    body: 'Registration and owner identity are reviewed before a laboratory becomes public. Suspension removes the listing and its prices at the same time.',
  },
  {
    title: 'One test identity',
    body: 'A canonical catalogue lets a patient compare CBC with CBC. Laboratory-specific naming and abbreviations are mapped to the same test.',
  },
  {
    title: 'No medical advice',
    body: 'LabScout is an intermediary for discovery. It does not order tests, interpret reports, or replace a clinician’s advice.',
  },
] as const;

export function AboutPage() {
  usePageMeta({
    title: 'About LabScout',
    description:
      'LabScout is a diagnostic laboratory discovery marketplace for Indore, built around verified listings, a canonical test catalogue and published prices.',
    canonicalPath: '/about',
  });

  return (
    <div className="container-page max-w-3xl py-12">
      <Badge tone="brand">About</Badge>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
        Making diagnostic pricing legible
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-600 sm:text-base">
        LabScout is being built for patients in Indore who want to know what a test costs before
        they travel across the city. The product is an intermediary: laboratories publish their
        catalogue, LabScout makes it comparable, and the performing laboratory remains responsible
        for the sample, the report and the final bill.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {PRINCIPLES.map((principle) => (
          <section
            key={principle.title}
            className="rounded-card border border-ink-200 bg-surface p-5 shadow-card"
          >
            <h2 className="text-base font-semibold text-ink-900">{principle.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">{principle.body}</p>
          </section>
        ))}
      </div>

      <section className="mt-10 border-t border-ink-200 pt-8">
        <h2 className="text-lg font-semibold text-ink-900">Where the product stands</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">
          Discovery and price comparison are available. Patient booking requests, laboratory
          dashboards, notifications and reviews are later milestones. The site marks those features
          as not open rather than showing a button that does nothing.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-700">
          Laboratory onboarding is invitation-led during the private preview. If you run a
          laboratory in Indore and want to be considered, use the contact page.
        </p>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/tests" className={buttonClasses({})}>
          Browse tests
        </Link>
        <Link to="/contact" className={buttonClasses({ variant: 'secondary' })}>
          Contact us
        </Link>
      </div>
    </div>
  );
}
