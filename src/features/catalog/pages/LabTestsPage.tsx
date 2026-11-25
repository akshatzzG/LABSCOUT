import { Link } from 'react-router';
import { useEffect, useState } from 'react';

import { useLabConsole } from '@/app/layouts/useLabConsole';
import { Button, EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatPaise } from '@/lib/format';
import type { DiagnosticTestSearchResult } from '@/shared/types/database';

import { BulkPriceEditor } from '../components/BulkPriceEditor';
import { TestSearchCombobox } from '../components/TestSearchCombobox';
import { useBulkUpsertLabTests, useDeleteLabTest, useLabOffers } from '../hooks';
import {
  offerDraftSchema,
  offerToPayload,
  paiseToRupeeInput,
  type LabTestPayload,
  type OfferDraft,
} from '../schemas';

function toDrafts(rows: ReturnType<typeof useLabOffers>['data']): OfferDraft[] {
  return (rows ?? []).map((row) => ({
    offerId: row.offer.id,
    diagnosticTestId: row.test.id,
    testName: row.test.name,
    shortName: row.test.short_name,
    categoryName: row.categoryName,
    price: paiseToRupeeInput(row.offer.price_paise),
    mrp: row.offer.list_price_paise === null ? '' : paiseToRupeeInput(row.offer.list_price_paise),
    tat: row.offer.report_tat_hours === null ? '' : String(row.offer.report_tat_hours),
    isAvailable: row.offer.is_available,
    homeCollectionAvailable: row.offer.home_collection_available,
    preparationNotes: row.offer.preparation_notes ?? '',
  }));
}

export function LabTestsPage() {
  const { laboratory, role } = useLabConsole();
  const { toast } = useToast();
  const offers = useLabOffers(laboratory.id);
  const savePrices = useBulkUpsertLabTests(laboratory.id);
  const removeOffer = useDeleteLabTest(laboratory.id);

  const [drafts, setDrafts] = useState<OfferDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<OfferDraft | null>(null);

  useEffect(() => {
    setDrafts(toDrafts(offers.data));
  }, [offers.data]);

  if (role === 'staff') {
    return (
      <div className="container-page flex max-w-4xl flex-col gap-4 py-8">
        <h2 className="text-lg font-semibold text-ink-900">Tests &amp; prices</h2>
        <p className="text-sm text-ink-600">
          Only owners and managers can change the price book. This is the current list.
        </p>

        {(offers.data ?? []).length === 0 ? (
          <p className="text-sm text-ink-500">No tests have been added yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-ink-200 bg-surface">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Current price book for this laboratory</caption>
              <thead className="border-b border-ink-200 bg-ink-50 text-left text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    Test
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Price
                  </th>
                  <th scope="col" className="px-3 py-2">
                    MRP
                  </th>
                  <th scope="col" className="px-3 py-2">
                    TAT
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Listed
                  </th>
                </tr>
              </thead>
              <tbody>
                {(offers.data ?? []).map((row) => (
                  <tr key={row.offer.id} className="border-b border-ink-100 last:border-b-0">
                    <td className="px-3 py-2">
                      <p className="font-medium text-ink-900">{row.test.name}</p>
                      <p className="text-xs text-ink-500">{row.categoryName}</p>
                    </td>
                    <td className="px-3 py-2">{formatPaise(row.offer.price_paise)}</td>
                    <td className="px-3 py-2">
                      {row.offer.list_price_paise ? formatPaise(row.offer.list_price_paise) : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {row.offer.report_tat_hours ? `${row.offer.report_tat_hours}h` : '—'}
                    </td>
                    <td className="px-3 py-2">{row.offer.is_available ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (offers.isLoading) {
    return (
      <div className="container-page flex flex-col gap-3 py-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (offers.isError) {
    return (
      <div className="container-page max-w-3xl py-8">
        <ErrorState
          title="We could not load the price book"
          onRetry={() => void offers.refetch()}
        />
      </div>
    );
  }

  const existingIds = new Set(drafts.map((draft) => draft.diagnosticTestId));

  function addTest(test: DiagnosticTestSearchResult) {
    setDrafts((current) => [
      ...current,
      {
        offerId: null,
        diagnosticTestId: test.id,
        testName: test.name,
        shortName: test.short_name,
        categoryName: test.category_name,
        price: '',
        mrp: '',
        tat: test.report_tat_hours === null ? '' : String(test.report_tat_hours),
        isAvailable: true,
        homeCollectionAvailable: true,
        preparationNotes: '',
      },
    ]);
  }

  async function save() {
    if (drafts.length === 0) {
      setError('Add at least one test before saving.');
      return;
    }

    const payloads: LabTestPayload[] = [];

    for (const draft of drafts) {
      const parsed = offerDraftSchema.safeParse(draft);
      if (!parsed.success) {
        setError(`${draft.testName}: ${parsed.error.issues[0]?.message ?? 'Check this row.'}`);
        return;
      }
      payloads.push(offerToPayload(parsed.data));
    }

    setError(null);

    try {
      const count = await savePrices.mutateAsync(payloads);
      toast({
        title: `Saved ${count} ${count === 1 ? 'price' : 'prices'}`,
        variant: 'success',
      });
    } catch (mutationError) {
      setError(toAppError(mutationError).message);
    }
  }

  async function confirmRemove() {
    if (!pendingRemove) return;

    try {
      if (pendingRemove.offerId) {
        await removeOffer.mutateAsync(pendingRemove.offerId);
        toast({ title: 'Test removed', variant: 'success' });
      } else {
        setDrafts((current) =>
          current.filter((draft) => draft.diagnosticTestId !== pendingRemove.diagnosticTestId),
        );
      }
      setPendingRemove(null);
    } catch (mutationError) {
      setError(toAppError(mutationError).message);
      setPendingRemove(null);
    }
  }

  return (
    <div className="container-page flex max-w-6xl flex-col gap-6 py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Tests &amp; prices</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            Pick canonical tests and set this laboratory&apos;s price. Saving is one transaction: if
            any row is invalid, none of the changes are applied. Every price change keeps an audit
            record of the old and the new amount.
          </p>
        </div>
        <Link
          to={`/lab/${laboratory.id}/packages`}
          className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Manage packages
        </Link>
      </header>

      <section className="rounded-card border border-ink-200 bg-surface p-4 shadow-card sm:p-5">
        <TestSearchCombobox
          existingTestIds={existingIds}
          disabled={savePrices.isPending}
          onSelect={addTest}
        />
      </section>

      {pendingRemove ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">
          <span>
            {pendingRemove.offerId
              ? `Remove ${pendingRemove.testName} from the price book?`
              : `Discard the unsaved ${pendingRemove.testName} row?`}
          </span>
          <span className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              isLoading={removeOffer.isPending}
              onClick={() => void confirmRemove()}
            >
              Remove
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPendingRemove(null)}>
              Cancel
            </Button>
          </span>
        </div>
      ) : null}

      {drafts.length === 0 ? (
        <EmptyState
          title="No tests yet"
          description="Search the canonical catalogue above to add the first test and set its price."
        />
      ) : (
        <BulkPriceEditor
          drafts={drafts}
          error={error}
          isSaving={savePrices.isPending}
          onChange={(next) => {
            setDrafts(next);
            setError(null);
          }}
          onRemove={setPendingRemove}
          onSave={() => void save()}
        />
      )}

      {drafts.length === 0 && error ? (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
