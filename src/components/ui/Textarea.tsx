import { useId } from 'react';
import type { ComponentPropsWithRef } from 'react';

import { cn } from '@/lib/cn';

import { FieldLabel } from './FieldLabel';

export type TextareaProps = Omit<ComponentPropsWithRef<'textarea'>, 'id'> & {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
};

/**
 * Multi-line counterpart to TextField. Same accessibility contract: associated
 * label, `aria-describedby` for hint and error, `aria-invalid` on failure.
 */
export function Textarea({
  id,
  label,
  hint,
  error,
  required = false,
  containerClassName,
  className,
  rows = 4,
  ...rest
}: TextareaProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;

  const describedBy =
    [hint && !error ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      <FieldLabel htmlFor={fieldId} required={required}>
        {label}
      </FieldLabel>

      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={cn(
          'w-full rounded-lg border border-ink-300 bg-surface px-3 py-2 text-sm text-ink-900 shadow-sm',
          'placeholder:text-ink-400 focus-visible:border-brand-600 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-600/30',
          'disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-500',
          error && 'border-danger-500 focus-visible:border-danger-600',
          className,
        )}
        {...rest}
      />

      {hint && !error ? (
        <p id={hintId} className="text-xs text-ink-500">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
