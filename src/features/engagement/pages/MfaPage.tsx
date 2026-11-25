import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button, ErrorState, Skeleton, TextField, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { usePageMeta } from '@/lib/seo';

import {
  useChallengeMfa,
  useEnrollMfa,
  useMfaStatus,
  useUnenrollMfa,
  useVerifyMfaChallenge,
  useVerifyMfaEnrollment,
} from '../hooks';
import { mfaCodeSchema } from '../schemas';

export function MfaPage() {
  const status = useMfaStatus();
  const enroll = useEnrollMfa();
  const verifyEnrollment = useVerifyMfaEnrollment();
  const challenge = useChallengeMfa();
  const verifyChallenge = useVerifyMfaChallenge();
  const unenroll = useUnenrollMfa();
  const { toast } = useToast();

  const [enrollment, setEnrollment] = useState<{
    factorId: string;
    qrCodeSvg: string;
    secret: string;
  } | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  usePageMeta({
    title: 'Admin security',
    description: 'Enrol and verify a TOTP second factor for admin actions.',
    canonicalPath: '/admin/security',
    noindex: true,
  });

  const mfa = status.data;
  const verifiedFactor = mfa?.factors.find((factor) => factor.status === 'verified');

  useEffect(() => {
    // A stale code from a previous attempt must never be silently reused.
    setError(null);
    setCode('');
  }, [enrollment?.factorId, challengeId]);

  async function handleEnroll() {
    setError(null);
    try {
      const factor = await enroll.mutateAsync();
      setEnrollment(factor);
      setChallengeId(null);
    } catch (cause) {
      setError(toAppError(cause).message);
    }
  }

  async function handleVerify() {
    setError(null);
    const parsed = mfaCodeSchema.safeParse(code);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a 6-digit code.');
      return;
    }

    try {
      if (enrollment) {
        await verifyEnrollment.mutateAsync({ factorId: enrollment.factorId, code: parsed.data });
        setEnrollment(null);
      } else if (verifiedFactor && challengeId) {
        await verifyChallenge.mutateAsync({
          factorId: verifiedFactor.id,
          challengeId,
          code: parsed.data,
        });
        setChallengeId(null);
      }
      toast({ title: 'Second factor verified', variant: 'success' });
      setCode('');
    } catch (cause) {
      setError(toAppError(cause).message);
    }
  }

  async function handleChallenge() {
    if (!verifiedFactor) return;
    setError(null);
    try {
      setChallengeId(await challenge.mutateAsync(verifiedFactor.id));
    } catch (cause) {
      setError(toAppError(cause).message);
    }
  }

  async function handleUnenroll() {
    if (!verifiedFactor) return;
    setError(null);
    try {
      await unenroll.mutateAsync(verifiedFactor.id);
      setChallengeId(null);
      toast({ title: 'Second factor removed', variant: 'success' });
    } catch (cause) {
      setError(toAppError(cause).message);
    }
  }

  return (
    <div className="container-page flex max-w-2xl flex-col gap-6 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Admin security</h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-600">
          Admin write actions require a verified second factor. Enrol an authenticator app, then
          enter a fresh 6-digit code each time you sign in to use the admin console.
        </p>
      </header>

      {status.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : status.isError ? (
        <ErrorState
          title="We could not read your security status"
          description="Reload to try again."
          onRetry={() => void status.refetch()}
        />
      ) : (
        <>
          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800"
            >
              {error}
            </p>
          ) : null}

          {enrollment ? (
            <section className="rounded-card border border-brand-200 bg-surface p-5 shadow-card">
              <h2 className="text-base font-semibold text-ink-900">1. Scan the QR code</h2>
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(enrollment.qrCodeSvg)}`}
                alt="Authenticator enrolment QR code"
                className="mt-4 size-44 rounded-lg border border-ink-200 bg-white p-2"
              />
              <p className="mt-3 text-xs leading-relaxed text-ink-600">
                Cannot scan? Enter this secret in your authenticator app:{' '}
                <code className="rounded bg-ink-100 px-1 py-0.5 font-mono text-[11px]">
                  {enrollment.secret}
                </code>
              </p>
              <div className="mt-4 max-w-xs">
                <TextField
                  label="6-digit code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                />
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  isLoading={verifyEnrollment.isPending}
                  disabled={code.length !== 6}
                  onClick={() => void handleVerify()}
                >
                  Verify and enable
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEnrollment(null);
                    setCode('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </section>
          ) : verifiedFactor ? (
            <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <ShieldCheck className="size-5 text-success-700" aria-hidden="true" />
                Authenticator enabled
              </h2>
              <p className="mt-2 text-sm text-ink-600">
                Current session assurance:{' '}
                <span className="font-medium">{mfa?.aal ?? 'unknown'}</span>.
                {mfa?.needsChallenge
                  ? ' Enter a fresh code to upgrade this session before an admin action.'
                  : ' This session is cleared for admin actions.'}
              </p>

              {mfa?.needsChallenge ? (
                <div className="mt-4 max-w-xs">
                  {challengeId === null ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={challenge.isPending}
                      onClick={() => void handleChallenge()}
                    >
                      Start verification
                    </Button>
                  ) : (
                    <>
                      <TextField
                        label="6-digit code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={code}
                        onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                      />
                      <div className="mt-3">
                        <Button
                          size="sm"
                          isLoading={verifyChallenge.isPending}
                          disabled={code.length !== 6}
                          onClick={() => void handleVerify()}
                        >
                          Verify code
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ) : null}

              <div className="mt-6 border-t border-ink-100 pt-4">
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={unenroll.isPending}
                  onClick={() => void handleUnenroll()}
                >
                  Remove authenticator
                </Button>
              </div>
            </section>
          ) : (
            <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
              <h2 className="text-base font-semibold text-ink-900">Set up an authenticator</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">
                No second factor is enrolled yet. Admin verification, suspension, catalogue merges
                and complaint triage are blocked until one is active.
              </p>
              <div className="mt-4">
                <Button isLoading={enroll.isPending} onClick={() => void handleEnroll()}>
                  Enrol TOTP
                </Button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
