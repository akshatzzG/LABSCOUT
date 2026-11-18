import { useQuery } from '@tanstack/react-query';
import { Inbox, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  SkeletonText,
  TextField,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/features/auth/useAuth';
import { useIdentity } from '@/features/auth/hooks/useIdentity';
import { toAppError } from '@/lib/errors';
import { formatDateIST, formatPaise } from '@/lib/format';
import { supabase } from '@/lib/supabase';

const BRAND_SWATCHES = [
  ['brand-50', 'bg-brand-50'],
  ['brand-100', 'bg-brand-100'],
  ['brand-200', 'bg-brand-200'],
  ['brand-300', 'bg-brand-300'],
  ['brand-400', 'bg-brand-400'],
  ['brand-500', 'bg-brand-500'],
  ['brand-600', 'bg-brand-600'],
  ['brand-700', 'bg-brand-700'],
  ['brand-800', 'bg-brand-800'],
  ['brand-900', 'bg-brand-900'],
] as const;

const INK_SWATCHES = [
  ['ink-100', 'bg-ink-100'],
  ['ink-200', 'bg-ink-200'],
  ['ink-300', 'bg-ink-300'],
  ['ink-400', 'bg-ink-400'],
  ['ink-500', 'bg-ink-500'],
  ['ink-700', 'bg-ink-700'],
  ['ink-900', 'bg-ink-900'],
] as const;

const STATUS_SWATCHES = [
  ['success-600', 'bg-success-600'],
  ['warning-600', 'bg-warning-600'],
  ['danger-600', 'bg-danger-600'],
  ['info-600', 'bg-info-600'],
] as const;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 border-t border-ink-200 py-10 first:border-t-0 first:pt-0">
      <div>
        <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
        {description ? <p className="mt-1 text-sm text-ink-500">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function SystemStatus() {
  const { status } = useAuth();
  const { profile, roles, isLoading: identityLoading } = useIdentity();

  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('health_check', {});
      if (error) throw toAppError(error);
      return data;
    },
    retry: false,
    refetchOnMount: 'always',
  });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-card border border-ink-200 bg-surface p-5">
        <p className="text-sm font-medium text-ink-800">Database</p>
        <div className="mt-3">
          {health.isPending ? <Skeleton className="h-6 w-32" /> : null}
          {health.isSuccess ? <Badge tone="success">health_check OK</Badge> : null}
          {health.isError ? <Badge tone="danger">Unreachable</Badge> : null}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-500">
          Calls the public <code className="rounded bg-ink-100 px-1">health_check()</code> RPC. If
          this is unreachable, run <code className="rounded bg-ink-100 px-1">npm run db:start</code>{' '}
          with Docker running, then reload.
        </p>
      </div>

      <div className="rounded-card border border-ink-200 bg-surface p-5">
        <p className="text-sm font-medium text-ink-800">Session</p>
        <div className="mt-3">
          {status === 'loading' || identityLoading ? <Skeleton className="h-6 w-32" /> : null}
          {status === 'anonymous' ? <Badge tone="neutral">Signed out</Badge> : null}
          {status === 'authenticated' ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">Signed in</Badge>
              {roles.map((role) => (
                <Badge key={role} tone="brand">
                  {role}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-500">
          {profile
            ? `${profile.full_name} · ${profile.email}`
            : 'Sign-in UI is implemented in milestone M2. Until then this panel proves the session and identity seam.'}
        </p>
      </div>
    </div>
  );
}

export function DesignSystemPage() {
  const { toast } = useToast();

  return (
    <div className="container-page py-12">
      <header className="max-w-2xl">
        <Badge tone="warning">Development only</Badge>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Design system</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Tokens and primitives that every feature builds on. This route is stripped from production
          builds. Use it to verify contrast, focus states and responsive behaviour before you
          compose a page.
        </p>
      </header>

      <div className="mt-10">
        <Section title="Colour" description="Brand, neutral and semantic ramps defined in @theme.">
          <div className="flex flex-wrap gap-2">
            {BRAND_SWATCHES.map(([name, className]) => (
              <div key={name} className="w-20">
                <div className={`h-14 rounded-lg border border-ink-200/60 ${className}`} />
                <p className="mt-1 text-[11px] text-ink-500">{name}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {INK_SWATCHES.map(([name, className]) => (
              <div key={name} className="w-20">
                <div className={`h-10 rounded-lg border border-ink-200/60 ${className}`} />
                <p className="mt-1 text-[11px] text-ink-500">{name}</p>
              </div>
            ))}
            {STATUS_SWATCHES.map(([name, className]) => (
              <div key={name} className="w-20">
                <div className={`h-10 rounded-lg border border-ink-200/60 ${className}`} />
                <p className="mt-1 text-[11px] text-ink-500">{name}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Typography" description="System UI stack — no web-font request, no CLS.">
          <div className="flex flex-col gap-2 rounded-card border border-ink-200 bg-surface p-6">
            <h1 className="text-3xl font-semibold tracking-tight">Heading 1 — 30px semibold</h1>
            <h2 className="text-2xl font-semibold tracking-tight">Heading 2 — 24px semibold</h2>
            <h3 className="text-lg font-semibold">Heading 3 — 18px semibold</h3>
            <p className="text-base leading-relaxed text-ink-600">
              Body — 16px with 1.6 line height for clinical copy that people actually read.
            </p>
            <p className="text-sm text-ink-600">Small — 14px for secondary information.</p>
            <p className="text-xs text-ink-500">Caption — 12px, only for metadata.</p>
            <p className="font-mono text-sm text-ink-700">LS-2601-000123 · ₹1,23,450.50</p>
          </div>
        </Section>

        <Section
          title="Buttons"
          description="One primary action per view. Loading keeps the label."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button isLoading>Submitting</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
          </div>
        </Section>

        <Section
          title="Form fields"
          description="Label, hint and error are wired for screen readers."
        >
          <div className="grid max-w-2xl gap-5 sm:grid-cols-2">
            <TextField label="Full name" placeholder="Priya Sharma" required />
            <TextField
              label="Phone number"
              placeholder="9876543210"
              hint="Used only to coordinate this booking."
            />
            <TextField
              label="Pincode"
              defaultValue="45200"
              error="Enter a valid 6-digit pincode."
              required
            />
            <TextField label="City" defaultValue="Indore" disabled />
          </div>
        </Section>

        <Section title="Feedback" description="Every async surface needs these four states.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-card border border-ink-200 bg-surface p-5">
              <p className="mb-3 text-sm font-medium text-ink-800">Skeleton</p>
              <SkeletonText lines={3} />
            </div>
            <div className="rounded-card border border-ink-200 bg-surface p-5">
              <p className="mb-3 text-sm font-medium text-ink-800">Toasts</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toast({ title: 'Booking request sent', variant: 'info' })}
                >
                  Info toast
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toast({
                      title: 'Laboratory verified',
                      description: 'The listing is now public.',
                      variant: 'success',
                    })
                  }
                >
                  Success toast
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toast({
                      title: 'Could not confirm booking',
                      description: 'The laboratory has already closed this request.',
                      variant: 'error',
                    })
                  }
                >
                  Error toast
                </Button>
              </div>
            </div>
            <EmptyState
              icon={Inbox}
              title="No bookings yet"
              description="When you request a test, it will appear here with its live status."
            />
            <ErrorState onRetry={() => void 0} />
          </div>
        </Section>

        <Section title="Formatting" description="Paise and IST are formatted in one place.">
          <div className="flex flex-wrap gap-4 rounded-card border border-ink-200 bg-surface p-5 font-mono text-sm">
            <span>{formatPaise(45050)}</span>
            <span>{formatPaise(12345050)}</span>
            <span>{formatDateIST(new Date())}</span>
            <span className="flex items-center gap-1 text-success-700">
              <ShieldCheck className="size-4" aria-hidden="true" /> verified
            </span>
          </div>
        </Section>

        <Section
          title="System status"
          description="Proves the browser → PostgREST → RLS path end to end."
        >
          <SystemStatus />
        </Section>
      </div>
    </div>
  );
}
