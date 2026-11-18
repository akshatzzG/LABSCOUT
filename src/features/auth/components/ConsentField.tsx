import { Link } from 'react-router';

import { Input } from '@/components/ui/Input';

import { CONSENT_VERSION } from '../schemas';

/**
 * DPDP evidence is the version recorded with the timestamp, not the checkbox
 * itself, so the version is shown to the person accepting it.
 */
export function ConsentField({
  checked,
  onChange,
  error,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}) {
  const errorId = 'signup-consent-error';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-3">
        <Input
          id="signup-consent"
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          className="mt-0.5 size-4 h-4 w-4 shrink-0 rounded border-ink-300 text-brand-700 accent-brand-700 shadow-none"
        />
        <label htmlFor="signup-consent" className="text-sm leading-relaxed text-ink-700">
          I have read and accept the{' '}
          <Link
            to="/privacy"
            className="font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Privacy Notice
          </Link>{' '}
          <span className="whitespace-nowrap">(version {CONSENT_VERSION})</span> and agree to
          LabScout storing my name, email address and phone number to manage my account and booking
          requests.
        </label>
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
