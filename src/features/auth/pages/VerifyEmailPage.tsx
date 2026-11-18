import { MailCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';

import { Button, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';

import { resendVerificationEmail } from '../api/account';
import { AuthCard } from '../components/AuthCard';
import { FormAlert } from '../components/FormAlert';

const COOLDOWN_SECONDS = 60;

export function VerifyEmailPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const stateEmail = (location.state as { email?: string } | null)?.email;
  const email = stateEmail ?? searchParams.get('email') ?? '';

  const [isSending, setIsSending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  async function resend() {
    if (!email) return;
    setIsSending(true);
    setError(null);
    try {
      await resendVerificationEmail(email);
      setSecondsLeft(COOLDOWN_SECONDS);
      toast({ title: 'Verification email sent', variant: 'success' });
    } catch (sendError) {
      setError(toAppError(sendError).message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <AuthCard
      title="Check your inbox"
      description={
        email ? `We sent a verification link to ${email}.` : 'We sent you a verification link.'
      }
      footer={
        <div className="flex flex-col gap-2 text-sm text-ink-600">
          <p>
            Wrong address?{' '}
            <Link
              to="/signup"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Start again
            </Link>
          </p>
          <p>
            Already verified?{' '}
            <Link
              to="/signin"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-lg border border-info-100 bg-info-50 p-4">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-info-600" aria-hidden="true" />
          <div className="text-sm leading-relaxed text-info-700">
            <p>Open the link to confirm your email address. It expires after 24 hours.</p>
            <p className="mt-1">Open it in this browser: the confirmation is tied to it.</p>
          </div>
        </div>

        {error ? <FormAlert>{error}</FormAlert> : null}

        {email ? (
          <Button
            variant="secondary"
            onClick={() => void resend()}
            isLoading={isSending}
            disabled={secondsLeft > 0}
            fullWidth
          >
            {secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Resend verification email'}
          </Button>
        ) : null}

        <p className="text-xs leading-relaxed text-ink-500">
          Still nothing? Check the spam folder. If the address is wrong you will need to register
          again with the correct one.
        </p>
      </div>
    </AuthCard>
  );
}
