import { Mail, MapPin, MessageSquare } from 'lucide-react';
import { Link } from 'react-router';

import { Badge } from '@/components/ui';
import { env } from '@/lib/env';
import { usePageMeta } from '@/lib/seo';

export function ContactPage() {
  usePageMeta({
    title: 'Contact LabScout',
    description:
      'How to reach LabScout about a listing, a price, privacy, or laboratory onboarding in Indore.',
    canonicalPath: '/contact',
  });

  const supportEmail = env.VITE_SUPPORT_EMAIL;

  return (
    <div className="container-page max-w-3xl py-12">
      <Badge tone="brand">Contact</Badge>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
        Get in touch
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-600 sm:text-base">
        Use the right channel so the enquiry reaches someone who can act on it. LabScout does not
        provide medical advice, and we cannot discuss a patient&apos;s results.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
            <MessageSquare className="size-4 text-brand-700" aria-hidden="true" />
            Listing, price or privacy
          </h2>
          {supportEmail ? (
            <>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">
                Email the LabScout team. Include the laboratory name and the page URL so we can
                check the exact row.
              </p>
              <a
                href={`mailto:${supportEmail}`}
                className="mt-3 inline-flex items-center gap-2 break-all text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
              >
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                {supportEmail}
              </a>
            </>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              A support address has not been configured for this environment. Before launch, set{' '}
              <code className="rounded bg-ink-100 px-1 py-0.5 text-xs">VITE_SUPPORT_EMAIL</code> so
              this page publishes a working address. In the meantime, use the contact details on the
              relevant laboratory&apos;s profile.
            </p>
          )}
        </section>

        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
            <MapPin className="size-4 text-brand-700" aria-hidden="true" />
            Laboratory onboarding
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            Onboarding is invitation-led during the private preview. Tell us the laboratory name,
            area and registration number, and we will explain the verification steps.
          </p>
          <Link
            to="/how-it-works"
            className="mt-3 inline-block text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Read how verification works
          </Link>
        </section>
      </div>

      <section className="mt-8 rounded-card border border-ink-200 bg-ink-50 p-5">
        <h2 className="text-base font-semibold text-ink-900">Test or booking enquiry</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">
          Contact the laboratory directly. Each laboratory profile lists its phone number, email,
          address and opening hours. Booking through LabScout is not open yet.
        </p>
        <Link
          to="/laboratories"
          className="mt-3 inline-block text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Find a laboratory
        </Link>
      </section>
    </div>
  );
}
