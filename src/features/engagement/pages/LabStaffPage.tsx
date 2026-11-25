import { useState, type FormEvent } from 'react';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { Button, EmptyState, ErrorState, Skeleton, TextField, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { usePageMeta } from '@/lib/seo';

import { engagementErrorDetail } from '../api/engagement';
import { useInviteLabMember, useSetLabMemberActive, useSetLabMemberRole, useStaff } from '../hooks';
import { staffInviteSchema, type StaffInviteValues } from '../schemas';

export function LabStaffPage() {
  const { laboratory, role } = useLabConsole();
  const staff = useStaff(laboratory.id);
  const invite = useInviteLabMember(laboratory.id);
  const setRole = useSetLabMemberRole(laboratory.id);
  const setActive = useSetLabMemberActive(laboratory.id);
  const { toast } = useToast();

  const [values, setValues] = useState<StaffInviteValues>({ email: '', role: 'staff' });
  const [error, setError] = useState<string | null>(null);

  usePageMeta({
    title: `Staff · ${laboratory.name}`,
    description: 'Manage who can access this laboratory console.',
    canonicalPath: `/lab/${laboratory.id}/staff`,
    noindex: true,
  });

  const isOwner = role === 'owner';

  async function handleInvite(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = staffInviteSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the invitation details.');
      return;
    }

    try {
      await invite.mutateAsync(parsed.data);
      setValues({ email: '', role: 'staff' });
      toast({ title: 'Team member added', variant: 'success' });
    } catch (cause) {
      setError(engagementErrorDetail(cause) ?? toAppError(cause).message);
    }
  }

  async function runAction(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      toast({ title: message, variant: 'success' });
    } catch (cause) {
      toast({ title: engagementErrorDetail(cause) ?? toAppError(cause).message, variant: 'error' });
    }
  }

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-8">
      <header>
        <h2 className="text-xl font-semibold tracking-tight text-ink-900">Staff access</h2>
        <p className="mt-1 text-sm text-ink-600">
          Only active members can open this console. Owners manage the roster; access is enforced by
          the database, not this page.
        </p>
      </header>

      {isOwner ? (
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          <h3 className="text-base font-semibold text-ink-900">Add a team member</h3>
          <p className="mt-1 text-xs text-ink-600">
            The person must already have a verified LabScout account with this email address.
          </p>
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => void handleInvite(event)}
          >
            <TextField
              label="Email address"
              type="email"
              required
              value={values.email}
              maxLength={254}
              containerClassName="min-w-56 flex-1"
              onChange={(event) => setValues((prev) => ({ ...prev, email: event.target.value }))}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="staff-role" className="text-sm font-medium text-ink-800">
                Role
              </label>
              <select
                id="staff-role"
                value={values.role}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    role: event.target.value as 'manager' | 'staff',
                  }))
                }
                className="h-11 rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900"
              >
                <option value="staff">Staff</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <Button type="submit" isLoading={invite.isPending}>
              Add member
            </Button>
          </form>
          {error ? (
            <p role="alert" className="mt-3 text-sm font-medium text-danger-700">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
        <h3 className="text-base font-semibold text-ink-900">Current roster</h3>
        {staff.isLoading ? (
          <Skeleton className="mt-4 h-40 w-full" />
        ) : staff.isError ? (
          <ErrorState
            title="We could not load the roster"
            description="Reload to try again."
            onRetry={() => void staff.refetch()}
          />
        ) : (staff.data ?? []).length === 0 ? (
          <EmptyState title="No members" description="No one has access to this laboratory yet." />
        ) : (
          <ul className="mt-4 divide-y divide-ink-100">
            {staff.data?.map(({ membership, profile }) => (
              <li
                key={membership.user_id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-ink-900">
                    {profile?.full_name ?? 'LabScout user'}
                  </p>
                  <p className="text-xs text-ink-500">{profile?.email ?? membership.user_id}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isOwner && membership.role !== 'owner' ? (
                    <select
                      aria-label={`Role for ${profile?.full_name ?? membership.user_id}`}
                      value={membership.role}
                      onChange={(event) =>
                        void runAction(
                          () =>
                            setRole.mutateAsync({
                              user: membership.user_id,
                              role: event.target.value as 'manager' | 'staff',
                            }),
                          'Role updated',
                        )
                      }
                      className="h-9 rounded-lg border border-ink-200 bg-surface px-2 text-xs text-ink-800"
                    >
                      <option value="staff">Staff</option>
                      <option value="manager">Manager</option>
                    </select>
                  ) : (
                    <span className="text-xs font-medium capitalize text-ink-600">
                      {membership.role}
                    </span>
                  )}
                  <span
                    className={`text-xs ${membership.is_active ? 'text-success-700' : 'text-ink-500'}`}
                  >
                    {membership.is_active ? 'Active' : 'Inactive'}
                  </span>
                  {isOwner && membership.role !== 'owner' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={setActive.isPending}
                      onClick={() =>
                        void runAction(
                          () =>
                            setActive.mutateAsync({
                              user: membership.user_id,
                              active: !membership.is_active,
                            }),
                          membership.is_active ? 'Access removed' : 'Access restored',
                        )
                      }
                    >
                      {membership.is_active ? 'Deactivate' : 'Reactivate'}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
