import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { Button, PasswordField, Skeleton, useToast } from '@/components/ui';
import { useZodForm } from '@/lib/forms';

import { updatePassword } from '../api/account';
import { exchangeCodeForSession } from '../api/session';
import { AuthCard } from '../components/AuthCard';
import { FormAlert } from '../components/FormAlert';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';
import { resetPasswordSchema } from '../schemas';

const RECOVERY_MARKER = 'labscout.recovery';

type Phase = 'checking' | 'ready' | 'invalid';

/**
 * Password reset screen.
 *
 * The form is only reachable after exchanging a recovery code. A merely
 * signed-in visitor who types this URL gets the "link expired" state — holding
 * a session is not proof that the password should be resettable.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const code = searchParams.get('code');
  const linkFailed = searchParams.has('error') || searchParams.has('error_code');

  const [phase, setPhase] = useState<Phase>('checking');
  const [linkError, setLinkError] = useState<string | null>(null);

  const form = useZodForm(resetPasswordSchema, { password: '', confirmPassword: '' });

  useEffect(() => {
    if (linkFailed) {
      setPhase('invalid');
      setLinkError('This reset link is invalid or has expired.');
      return;
    }

    // Survives a reload after the code was already exchanged (the query string
    // is gone but the recovery session is live in this tab).
    if (window.sessionStorage.getItem(RECOVERY_MARKER) === '1') {
      setPhase('ready');
      return;
    }

    if (!code) {
      setPhase('invalid');
      setLinkError('Open the reset link from your email to continue.');
      return;
    }

    let cancelled = false;

    exchangeCodeForSession(code)
      .then(() => {
        if (cancelled) return;
        window.sessionStorage.setItem(RECOVERY_MARKER, '1');
        setPhase('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setLinkError('This reset link is invalid or has expired. Request a new one.');
        setPhase('invalid');
      });

    return () => {
      cancelled = true;
    };
  }, [code, linkFailed]);

  if (phase === 'checking') {
    return (
      <AuthCard title="Checking your link" description="One moment while we verify it.">
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-2/3" />
          <span className="sr-only">Verifying the reset link…</span>
        </div>
      </AuthCard>
    );
  }

  if (phase === 'invalid') {
    return (
      <AuthCard
        title="Reset link unavailable"
        description="Reset links are single-use and expire after one hour."
        footer={
          <p className="text-sm text-ink-600">
            <Link
              to="/signin"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        }
      >
        <div className="flex flex-col gap-4">
          <FormAlert>{linkError}</FormAlert>
          <p className="text-sm leading-relaxed text-ink-600">
            Open the most recent email we sent, in this browser. If it has expired, request a new
            link.
          </p>
          <Link
            to="/forgot-password"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800"
          >
            Request a new link
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      description="You will stay signed in on this device; other sessions are unaffected."
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit(async (values) => {
            await updatePassword(values.password);
            window.sessionStorage.removeItem(RECOVERY_MARKER);
            toast({ title: 'Password updated', variant: 'success' });
            void navigate('/account', { replace: true });
          });
        }}
      >
        {form.formError ? <FormAlert>{form.formError}</FormAlert> : null}

        <div className="flex flex-col gap-2">
          <PasswordField
            label="New password"
            autoComplete="new-password"
            required
            value={form.values.password}
            error={form.errors.password}
            onChange={(event) => form.setValue('password', event.target.value)}
          />
          <PasswordStrengthMeter password={form.values.password} />
        </div>

        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          required
          value={form.values.confirmPassword}
          error={form.errors.confirmPassword}
          onChange={(event) => form.setValue('confirmPassword', event.target.value)}
        />

        <Button type="submit" fullWidth size="lg" isLoading={form.isSubmitting}>
          {form.isSubmitting ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </AuthCard>
  );
}
