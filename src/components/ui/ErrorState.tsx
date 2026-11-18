import { AlertTriangle } from 'lucide-react';

import { cn } from '@/lib/cn';

import { Button } from './Button';

export type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
};

/**
 * Inline failure surface. Copy is deliberately generic: the user gets a next
 * step, while the technical detail goes to Sentry via the error boundary.
 */
export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this right now. Please try again in a moment.',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-danger-100 bg-danger-50 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-surface text-danger-600">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold text-ink-900">{title}</h3>
      <p className="max-w-sm text-sm text-ink-600">{description}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
