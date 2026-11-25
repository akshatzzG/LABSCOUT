import { LogOut, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';

import { Badge, Button, ErrorState, Skeleton, useToast } from '@/components/ui';
import { formatDateIST } from '@/lib/format';
import type { AppRole } from '@/shared/types/database';

import { signOut } from '../api/account';
import { AvatarUploader } from '../components/AvatarUploader';
import { DeleteAccountPanel } from '../components/DeleteAccountPanel';
import { ProfileForm } from '../components/ProfileForm';
import { useIdentity } from '../hooks/useIdentity';
import { useAuth } from '../useAuth';
import { CONSENT_VERSION } from '../schemas';

const ROLE_LABELS: Record<AppRole, string> = {
  patient: 'Patient',
  lab_owner: 'Laboratory owner',
  lab_staff: 'Laboratory staff',
  admin: 'Administrator',
};

function Section({
  title,
  description,
  children,
  tone = 'default',
}: {
  title: string;
  description?: string;
  children: ReactNode;
  tone?: 'default' | 'danger';
}) {
  return (
    <section
      className={
        tone === 'danger'
          ? 'rounded-card border border-danger-100 bg-surface p-5 shadow-card sm:p-6'
          : 'rounded-card border border-ink-200 bg-surface p-5 shadow-card sm:p-6'
      }
    >
      <h2 className="text-base font-semibold text-ink-900">{title}</h2>
      {description ? <p className="mt-1 text-sm text-ink-600">{description}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function AccountPage() {
  const { session } = useAuth();
  const { profile, roles, isLoading, isError, refetch } = useIdentity();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-72 w-full" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div className="container-page py-16">
        <ErrorState
          title="We could not load your account"
          description="The request failed. This is usually temporary."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const email = session?.user.email ?? profile.email;
  const emailVerified = Boolean(session?.user.email_confirmed_at);

  async function handleSignOutEverywhere() {
    setIsSigningOut(true);
    try {
      await signOut();
      toast({ title: 'Signed out on every device', variant: 'success' });
      void navigate('/', { replace: true });
    } catch {
      toast({ title: 'Could not sign out', description: 'Try again.', variant: 'error' });
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <>
      <div className="container-page flex flex-col gap-6 py-10">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Your account</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-600">
            {email}
            {emailVerified ? (
              <Badge tone="success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Verified
              </Badge>
            ) : (
              <Badge tone="warning">Verification pending</Badge>
            )}
          </p>
        </header>

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-start">
          <div className="flex flex-col gap-4">
            <Section title="Profile" description="Shown to the laboratory on a booking request.">
              <div className="flex flex-col gap-5">
                <AvatarUploader
                  userId={profile.id}
                  path={profile.avatar_path}
                  fullName={profile.full_name}
                  onChanged={() => void refetch()}
                />
                <div className="border-t border-ink-200 pt-5">
                  <ProfileForm
                    key={`${profile.updated_at}-${profile.avatar_path ?? ''}`}
                    fullName={profile.full_name}
                    phone={profile.phone}
                    city={profile.preferred_city}
                  />
                </div>
              </div>
            </Section>

            <Section
              title="Access"
              description="Capabilities attached to this account. Per-laboratory authority is separate and is granted by that laboratory."
            >
              <div className="flex flex-wrap gap-2">
                {roles.length > 0 ? (
                  roles.map((role) => (
                    <Badge key={role} tone="brand">
                      {ROLE_LABELS[role]}
                    </Badge>
                  ))
                ) : (
                  <p className="text-sm text-ink-600">No roles assigned.</p>
                )}
              </div>

              {roles.includes('admin') ? (
                <p className="mt-3 text-sm leading-relaxed text-ink-600">
                  <Link
                    to="/admin/security"
                    className="font-medium text-brand-700 underline-offset-4 hover:underline"
                  >
                    Manage admin two-factor authentication
                  </Link>
                  <span className="block text-xs text-ink-500">
                    Admin write actions require a verified second factor.
                  </span>
                </p>
              ) : null}
            </Section>
          </div>

          <div className="flex flex-col gap-4">
            <Section title="Account details">
              <dl className="flex flex-col gap-3 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-500">Email</dt>
                  <dd className="truncate font-medium text-ink-800">{email}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-500">Member since</dt>
                  <dd className="font-medium text-ink-800">{formatDateIST(profile.created_at)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-500">Privacy Notice</dt>
                  <dd className="text-right font-medium text-ink-800">
                    {profile.consent_version ? (
                      <>
                        v{profile.consent_version}
                        {profile.consent_version !== CONSENT_VERSION ? (
                          <span className="block text-xs font-normal text-warning-700">
                            A newer notice is available.
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="font-normal text-ink-500">Not recorded</span>
                    )}
                  </dd>
                </div>
                {profile.consent_at ? (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-ink-500">Accepted</dt>
                    <dd className="font-medium text-ink-800">
                      {formatDateIST(profile.consent_at)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <p className="mt-4 text-xs leading-relaxed text-ink-500">
                Read the{' '}
                <Link
                  to="/privacy"
                  className="font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  Privacy Notice
                </Link>
                . Email addresses cannot be changed here; contact support so we can verify
                ownership.
              </p>
            </Section>

            <Section title="Security">
              <div className="flex flex-col gap-3 text-sm text-ink-600">
                <p className="leading-relaxed">
                  To change your password we email a single-use link. That link only works once and
                  expires after one hour.
                </p>
                <div>
                  <Link
                    to="/forgot-password"
                    className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                  >
                    Send a password reset link
                  </Link>
                </div>
                <div className="border-t border-ink-200 pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={isSigningOut}
                    onClick={() => void handleSignOutEverywhere()}
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    Sign out of all devices
                  </Button>
                </div>
              </div>
            </Section>

            <Section title="Delete account" tone="danger">
              <DeleteAccountPanel />
            </Section>
          </div>
        </div>
      </div>
    </>
  );
}
