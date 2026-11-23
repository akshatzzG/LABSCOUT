import { Link } from 'react-router';

import { Badge } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

export function TermsPage() {
  usePageMeta({
    title: 'Terms of use',
    description:
      'Draft terms of use for LabScout, a diagnostic laboratory discovery and price comparison service in Indore.',
    canonicalPath: '/terms',
    noindex: true,
  });

  return (
    <div className="container-page max-w-3xl py-12">
      <Badge tone="warning">Draft pending legal review</Badge>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900">Terms of use</h1>
      <p className="mt-2 text-sm text-ink-500">
        These terms describe the service as it exists today. They are not final and must be reviewed
        by counsel before launch.
      </p>

      <div className="mt-8 flex flex-col gap-8 text-sm leading-relaxed text-ink-700">
        <section>
          <h2 className="text-lg font-semibold text-ink-900">1. What LabScout is</h2>
          <p className="mt-2">
            LabScout is an intermediary that helps patients discover diagnostic laboratories,
            compare standardized test prices, and find each laboratory&apos;s contact details. We do
            not perform tests, collect samples, issue reports, or provide medical advice. The
            laboratory you choose is responsible for the service it provides and for its final
            price.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">2. Information on the site</h2>
          <p className="mt-2">
            Listings, prices, report times and home-collection details are published by
            laboratories. We require a laboratory to be verified before it appears publicly, but we
            cannot promise that every detail is current at the moment you read it. Confirm the final
            price and timing with the laboratory.
          </p>
          <p className="mt-2">
            A price shown is for the named canonical test as published by that laboratory. It does
            not include any additional service the laboratory may charge for separately unless the
            laboratory has included it.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">3. No medical advice</h2>
          <p className="mt-2">
            LabScout does not recommend tests, interpret results, or replace a qualified clinician.
            If you have a medical concern, consult a registered medical practitioner. In an
            emergency, contact emergency services.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">4. Booking is not open yet</h2>
          <p className="mt-2">
            This release does not accept booking requests or payments. A laboratory profile shows
            the laboratory&apos;s own contact details so you can arrange a test directly. Any
            arrangement you make with a laboratory is between you and that laboratory.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">5. Accounts</h2>
          <p className="mt-2">
            You are responsible for keeping your account credentials secure and for the accuracy of
            the information you provide. Do not create an account on behalf of someone else without
            their permission. You can request account deletion from your account page.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">6. Acceptable use</h2>
          <p className="mt-2">
            Do not scrape the site at a rate that degrades it, attempt to access another
            laboratory&apos;s private console, upload unlawful content, or use the service to
            mislead patients. We may suspend access that threatens the service or another person.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">7. Privacy</h2>
          <p className="mt-2">
            How we handle personal data is described in the{' '}
            <Link
              to="/privacy"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Privacy Notice
            </Link>
            . The notice is the operative description of what is collected today.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">8. Changes</h2>
          <p className="mt-2">
            The service and these terms will change as booking, dashboards and reviews are added.
            Material changes will be dated and, where appropriate, surfaced in the product.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">9. Contact</h2>
          <p className="mt-2">
            Questions about these terms can be sent through the{' '}
            <Link
              to="/contact"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              contact page
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
