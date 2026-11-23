import { useState } from 'react';
import { Link } from 'react-router';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { Badge, Button, EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { toAppError } from '@/lib/errors';

import type { LabPackageRow } from '../api/catalog';
import { PackageBuilder } from '../components/PackageBuilder';
import { useLabOffers, useLabPackages, useSavePackage } from '../hooks';
import type { PackageFormValues } from '../schemas';

export function LabPackagesPage() {
  const { laboratory, role } = useLabConsole();
  const { toast } = useToast();
  const offers = useLabOffers(laboratory.id);
  const packages = useLabPackages(laboratory.id);
  const savePackage = useSavePackage(laboratory.id);

  const [editing, setEditing] = useState<'new' | LabPackageRow | null>(null);

  const offerByTestId = new Map((offers.data ?? []).map((row) => [row.test.id, row]));

  function itemised(row: LabPackageRow): number {
    return row.testIds.reduce(
      (total, testId) => total + (offerByTestId.get(testId)?.offer.price_paise ?? 0),
      0,
    );
  }

  if (role === 'staff') {
    return (
      <div className="container-page flex max-w-4xl flex-col gap-4 py-8">
        <h2 className="text-lg font-semibold text-ink-900">Packages</h2>
        <p className="text-sm text-ink-600">
          Only owners and managers can change packages. This is the current list.
        </p>
        {(packages.data ?? []).length === 0 ? (
          <p className="text-sm text-ink-500">No packages yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {(packages.data ?? []).map((row) => (
              <li
                key={row.package.id}
                className="rounded-card border border-ink-200 bg-surface p-4"
              >
                <p className="font-medium text-ink-900">{row.package.name}</p>
                <p className="text-sm text-ink-600">
                  {formatPaise(row.package.price_paise)} · {row.testIds.length}{' '}
                  {row.testIds.length === 1 ? 'test' : 'tests'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (offers.isLoading || packages.isLoading) {
    return (
      <div className="container-page flex flex-col gap-3 py-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (offers.isError || packages.isError) {
    return (
      <div className="container-page max-w-3xl py-8">
        <ErrorState
          title="We could not load the packages"
          onRetry={() => {
            void offers.refetch();
            void packages.refetch();
          }}
        />
      </div>
    );
  }

  async function submit(values: PackageFormValues) {
    try {
      await savePackage.mutateAsync({
        packageId: editing === 'new' || editing === null ? null : editing.package.id,
        values,
      });
      toast({ title: editing === 'new' ? 'Package created' : 'Package saved', variant: 'success' });
      setEditing(null);
    } catch (error) {
      toast({
        title: 'The package was not saved',
        description: toAppError(error).message,
        variant: 'error',
      });
      throw error;
    }
  }

  return (
    <div className="container-page flex max-w-5xl flex-col gap-6 py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Packages</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            Bundle tests the laboratory already offers. The database refuses a package that mixes in
            another laboratory&apos;s test or a test missing from your price book.
          </p>
        </div>
        <Link
          to={`/lab/${laboratory.id}/tests`}
          className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Manage tests &amp; prices
        </Link>
      </header>

      {editing ? (
        <section className="rounded-card border border-ink-200 bg-surface p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-ink-900">
              {editing === 'new' ? 'New package' : `Edit ${editing.package.name}`}
            </h3>
          </div>
          <PackageBuilder
            key={editing === 'new' ? 'new' : editing.package.id}
            offeredTests={offers.data ?? []}
            initial={editing === 'new' ? null : editing}
            isSaving={savePackage.isPending}
            onSubmit={submit}
            onCancel={() => setEditing(null)}
          />
        </section>
      ) : (
        <Button
          className="w-fit"
          onClick={() => setEditing('new')}
          disabled={(offers.data ?? []).length === 0}
        >
          New package
        </Button>
      )}

      {(offers.data ?? []).length === 0 && !editing ? (
        <p className="text-sm text-ink-500">
          Add at least one test to the price book before building a package.
        </p>
      ) : null}

      {(packages.data ?? []).length === 0 ? (
        <EmptyState
          title="No packages yet"
          description="Create a bundle from tests already in the price book."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {(packages.data ?? []).map((row) => {
            const total = itemised(row);
            const saving = total - row.package.price_paise;

            return (
              <li
                key={row.package.id}
                className="rounded-card border border-ink-200 bg-surface p-4 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-ink-900">{row.package.name}</h3>
                      {row.package.is_active ? (
                        <Badge tone="success">Listed</Badge>
                      ) : (
                        <Badge tone="neutral">Hidden</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-ink-600">
                      {row.testIds.length} {row.testIds.length === 1 ? 'test' : 'tests'} ·{' '}
                      {formatPaise(row.package.price_paise)}
                      {row.package.list_price_paise
                        ? ` · MRP ${formatPaise(row.package.list_price_paise)}`
                        : ''}
                    </p>
                    <p className="mt-1 text-xs text-ink-500">
                      Itemised total {formatPaise(total)}
                      {saving > 0 ? ` · customer saves ${formatPaise(saving)}` : ' · no saving'}
                    </p>
                  </div>

                  <Button size="sm" variant="secondary" onClick={() => setEditing(row)}>
                    Edit
                  </Button>
                </div>

                <ul className="mt-3 flex flex-wrap gap-2">
                  {row.testIds.map((testId) => {
                    const offer = offerByTestId.get(testId);
                    return (
                      <li
                        key={testId}
                        className="rounded-full bg-ink-100 px-2.5 py-1 text-xs text-ink-700"
                      >
                        {offer?.test.name ?? 'Unavailable test'}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
