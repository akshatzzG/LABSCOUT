import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { Skeleton, useToast } from '@/components/ui';

import { exchangeCodeForSession } from '../api/session';
import { AuthCard } from '../components/AuthCard';
import { FormAlert } from '../components/FormAlert';

/**
 * Landing page for the email-confirmation link.
 *
 * Explicit exchange (rather than relying on `detectSessionInUrl`) means the URL
 * is handled once, visibly, and errors are explained instead of silently
 * leaving the visitor on the home page still signed out.
 */
export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const code = searchParams.get('code');
  const linkFailed = searchParams.has('error') || searchParams.has('error_code');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (linkFailed) {
      setError('This confirmation link is invalid or has expired. Sign in to request a new one.');
      return;
    }

    if (!code) {
      setError('This link is incomplete. Open the full link from your email.');
      return;
    }

    let cancelled = false;

    exchangeCodeForSession(code)
      .then(() => {
        if (cancelled) return;
        toast({
          title: 'Email verified',
          description: 'Your account is ready.',
          variant: 'success',
        });
        void navigate('/account', { replace: true });
      })
      .catch(() => {
        if (cancelled) return;
        setError(
          'We could not confirm this link. It may have expired, or it may have been opened in a different browser than the one you signed up in.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [code, linkFailed, navigate, toast]);

  return (
    <AuthCard
      title={error ? 'Confirmation link failed' : 'Confirming your email'}
      description={error ? undefined : 'This takes a moment.'}
      footer={
        error ? (
          <div className="flex flex-col gap-2 text-sm">
            <Link
              to="/signin"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Go to sign in
            </Link>
            <Link
              to="/signup"
              className="font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              Register again
            </Link>
          </div>
        ) : undefined
      }
    >
      {error ? (
        <FormAlert>{error}</FormAlert>
      ) : (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <span className="sr-only">Confirming your email address…</span>
        </div>
      )}
    </AuthCard>
  );
}
