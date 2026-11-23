import { Link } from 'react-router';

import { Badge } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

import { CONSENT_VERSION } from '@/features/auth/schemas';

/**
 * Privacy notice.
 *
 * Deliberately concrete about what the application actually stores today —
 * placeholder legal prose is worse than none because it hides what is really
 * collected. The grievance-officer details are a launch blocker, not an
 * omission to paper over.
 */
export function PrivacyPage() {
  usePageMeta({
    title: 'Privacy Notice',
    description:
      'What LabScout collects, why, how long it is kept, and how to exercise your rights. Draft pending legal review.',
    canonicalPath: '/privacy',
    noindex: true,
  });

  return (
    <div className="container-page max-w-3xl py-12">
      <Badge tone="warning">Draft pending legal review</Badge>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Privacy Notice</h1>
      <p className="mt-2 text-sm text-ink-500">
        Version {CONSENT_VERSION} · Applies to the LabScout website and your LabScout account.
      </p>

      <div className="mt-8 flex flex-col gap-8 text-sm leading-relaxed text-ink-700">
        <section>
          <h2 className="text-lg font-semibold text-ink-900">Who we are</h2>
          <p className="mt-2">
            LabScout is a discovery and booking intermediary for diagnostic laboratories in Indore,
            Madhya Pradesh. Laboratory services are performed by the laboratories themselves.
            LabScout does not perform tests or interpret reports.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">What we store</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Your name, email address and optional mobile number.</li>
            <li>An optional profile photo, stored in a private bucket.</li>
            <li>The version of this notice you accepted and the time you accepted it.</li>
            <li>Your account roles (for example patient or laboratory owner).</li>
            <li>
              Sign-in metadata handled by our authentication provider: session identifiers and the
              time your email address was verified.
            </li>
          </ul>
          <p className="mt-2">
            We do not receive your medical reports through this website, and we do not ask for
            health information when you register.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">Why we store it</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>To create and secure your account, including email verification.</li>
            <li>To route a booking request to the laboratory you choose.</li>
            <li>To let that laboratory contact you about the booking you requested.</li>
            <li>To meet accounting and legal record-keeping obligations.</li>
          </ul>
          <p className="mt-2">
            We rely on your consent for account data and on the performance of the service you
            request for booking data. Withdrawing consent means deleting your account.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">How long we keep it</h2>
          <p className="mt-2">
            Account details are kept until you delete your account. Booking records are kept for
            three years without your personal details, so that payments, complaints and disputes can
            still be traced. When you delete your account, your name, phone number, photo, email
            address and sign-in credentials are removed immediately and every session is revoked.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">Your rights</h2>
          <p className="mt-2">
            You can see the data in your account on the{' '}
            <Link
              to="/account"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              account page
            </Link>
            , correct your name, phone number and city there, and delete your account from the same
            page. Deletion is irreversible. If you believe your data is wrong and cannot fix it
            yourself, contact us before deleting the account.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">Who processes it</h2>
          <p className="mt-2">
            Account data is stored in a managed Postgres database and authentication service. Our
            payment, messaging and analytics providers are not yet integrated; when they are, this
            notice will name them and the data shared with each before they go live.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink-900">Contact</h2>
          <p className="mt-2">
            A grievance officer and a monitored contact address must be published here before public
            launch. Until then this site accepts no registrations beyond internal testing.
          </p>
        </section>

        <p className="border-t border-ink-200 pt-4 text-xs text-ink-500">
          This notice describes the software as built. It is not legal advice, and it is not final
          until reviewed against the Digital Personal Data Protection Act, 2023 and published with
          the contact details of the grievance officer.
        </p>
      </div>
    </div>
  );
}
