import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

type FormAlertVariant = 'error' | 'success' | 'info';

const ICONS = {
  error: AlertTriangle,
  success: CheckCircle2,
  info: Info,
} as const;

const TONES = {
  error: 'border-danger-100 bg-danger-50 text-danger-700',
  success: 'border-success-100 bg-success-50 text-success-700',
  info: 'border-info-100 bg-info-50 text-info-700',
} as const;

/**
 * Inline message that belongs to a form, not to the page.
 *
 * `role="alert"` only for failures: a success message must not interrupt a
 * screen-reader user mid-sentence.
 */
export function FormAlert({
  variant = 'error',
  children,
}: {
  variant?: FormAlertVariant;
  children: ReactNode;
}) {
  const Icon = ICONS[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('flex gap-2.5 rounded-lg border p-3 text-sm', TONES[variant])}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}
