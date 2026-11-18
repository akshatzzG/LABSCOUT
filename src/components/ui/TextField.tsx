import { useId } from 'react';
import type { ComponentPropsWithRef } from 'react';

import { cn } from '@/lib/cn';

import { Input } from './Input';

export type TextFieldProps = Omit<ComponentPropsWithRef<'input'>, 'id'> & {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
};

/**
 * Labelled text input with hint and error wiring.
 *
 * Accessibility is built in rather than left to each caller: the label is
 * associated, the hint/error become `aria-describedby`, and `aria-invalid`
 * tracks the error state.
 */
export function TextField({
  id,
  label,
  hint,
  error,
  required = false,
  containerClassName,
  className,
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;

  const describedBy =
    [hint && !error ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      <label htmlFor={fieldId} className="text-sm font-medium text-ink-800">
        {label}
        {required ? (
          <span className="ml-0.5 text-danger-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <Input
        id={fieldId}
        className={className}
        {...rest}
        required={required}
        invalid={Boolean(error)}
        aria-describedby={describedBy}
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
