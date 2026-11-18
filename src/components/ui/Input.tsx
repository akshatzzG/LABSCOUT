import type { ComponentPropsWithRef } from 'react';

import { cn } from '@/lib/cn';

export type InputProps = ComponentPropsWithRef<'input'> & {
  /** Renders the error affordance and sets aria-invalid. */
  invalid?: boolean;
};

export function Input({ className, invalid = false, ...rest }: InputProps) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900 shadow-xs',
        'placeholder:text-ink-400',
        'transition-colors focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20',
        'disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400',
        invalid && 'border-danger-500 focus:border-danger-600 focus:ring-danger-500/20',
        className,
      )}
      {...rest}
      aria-invalid={invalid || undefined}
    />
  );
}
