import { CalendarCheck, FlaskConical, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

const POINTS = [
  {
    icon: FlaskConical,
    title: 'One test, many laboratories',
    body: 'Standardized test identities make prices comparable instead of guesswork.',
  },
  {
    icon: CalendarCheck,
    title: 'The laboratory confirms',
    body: 'A request is not a booking until the laboratory accepts it. No phantom slots.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified listings only',
    body: 'Registration documents are reviewed before a laboratory goes public.',
  },
] as const;

/**
 * Two-panel shell for the auth screens. The brand panel is decorative and
 * hidden below `lg`, so the form is the first thing on a phone.
 */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="container-page grid min-h-[calc(100dvh-8rem)] gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:py-16">
      <aside className="hidden max-w-lg lg:block">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
          LabScout · Indore
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink-900">
          Transparent prices. Confirmed bookings.
        </h2>
        <ul className="mt-8 grid gap-5">
          {POINTS.map((point) => (
            <li key={point.title} className="flex gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <point.icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-900">{point.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-600">{point.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>

      <section className="w-full rounded-card border border-ink-200 bg-surface p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="mt-2 text-sm leading-relaxed text-ink-600">{description}</p>
        ) : null}

        <div className="mt-6">{children}</div>

        {footer ? <div className="mt-6 border-t border-ink-200 pt-4">{footer}</div> : null}
      </section>
    </div>
  );
}
