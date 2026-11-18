import { MailWarning } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';

import { resendVerificationEmail } from '../api/account';
import { useAuth } from '../useAuth';

const RESEND_COOLDOWN_MS = 60_000;

function useCooldown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  if (until === null) return 0;
  return Math.max(0, Math.ceil((until - now) / 1000));
}

/**
 * Shown only for a signed-in but unconfirmed account. The address is echoed
 * back so people notice a typo before waiting for a message that will never
 * arrive.
 */
export function VerifyEmailBanner() {
  const { session } = useAuth();
  const { toast } = useToast();
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [isSending, setIsSending] = useState(false);
  const secondsLeft = useCooldown(cooldownUntil);

  const email = session?.user.email;
  const needsVerification = Boolean(session) && !session?.user.email_confirmed_at;

  if (!needsVerification || !email) return null;

  async function resend() {
    if (!email) return;
    setIsSending(true);
    try {
      await resendVerificationEmail(email);
      setCooldownUntil(Date.now() + RESEND_COOLDOWN_MS);
      toast({
        title: 'Verification email sent',
        description: `Check ${email}.`,
        variant: 'success',
      });
    } catch (error) {
      const appError = toAppError(error);
      toast({ title: 'Could not send the email', description: appError.message, variant: 'error' });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="border-b border-warning-100 bg-warning-50">
      <div className="container-page flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-sm text-warning-700">
          <MailWarning className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Verify <span className="font-medium">{email}</span> to request bookings. Check your
            inbox, including spam.
          </span>
        </p>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => void resend()}
          isLoading={isSending}
          disabled={secondsLeft > 0}
        >
          {secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Resend email'}
        </Button>
      </div>
    </div>
  );
}
