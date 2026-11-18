import { Check, X } from 'lucide-react';

import { cn } from '@/lib/cn';

import { passwordChecks } from '../schemas';

/**
 * Live feedback against the same rules the schema enforces.
 *
 * It is a checklist, not a score: telling someone "strong" without saying which
 * rule is missing is the pattern that makes people add "!" to the end.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  if (password.length === 0) return null;

  const checks = passwordChecks(password);
  const met = checks.filter((check) => check.met).length;
  const complete = met === checks.length;

  return (
    <div className="rounded-lg border border-ink-200 bg-ink-50 p-3">
      <p className="text-xs font-medium text-ink-700" aria-live="polite">
        {complete
          ? 'Password meets the requirements.'
          : `${met} of ${checks.length} requirements met.`}
      </p>
      <ul className="mt-2 grid gap-1.5">
        {checks.map((check) => (
          <li key={check.id} className="flex items-center gap-2 text-xs">
            {check.met ? (
              <Check className="size-3.5 shrink-0 text-success-600" aria-hidden="true" />
            ) : (
              <X className="size-3.5 shrink-0 text-ink-400" aria-hidden="true" />
            )}
            <span className={cn(check.met ? 'text-ink-700' : 'text-ink-500')}>
              {check.label}
              <span className="sr-only">{check.met ? ' — met' : ' — not met'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
