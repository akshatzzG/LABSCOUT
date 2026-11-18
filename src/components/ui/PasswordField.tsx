import { Eye, EyeOff } from 'lucide-react';
import { useId, useState } from 'react';
import type { ComponentPropsWithRef } from 'react';

import { cn } from '@/lib/cn';

import { FieldLabel } from './FieldLabel';
import { Input } from './Input';

export type PasswordFieldProps = Omit<ComponentPropsWithRef<'input'>, 'id' | 'type'> & {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  autoComplete: 'current-password' | 'new-password';
};

/**
 * Password input with a visibility toggle.
 *
 * The toggle is a real button with `aria-pressed` and a changing label, not an
 * icon-only affordance: typing a password blind is the most common cause of
 * "wrong password" support requests.
 */
export function PasswordField({
  id,
  label,
  hint,
  error,
  required = false,
  autoComplete,
  className,
  ...rest
}: PasswordFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const [visible, setVisible] = useState(false);

  const describedBy =
    [hint && !error ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={fieldId} required={required}>
        {label}
      </FieldLabel>

      <div className="relative">
        <Input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          className={cn('pr-12', className)}
          {...rest}
          required={required}
          invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-pressed={visible}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-ink-500 transition-colors hover:text-ink-800"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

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
