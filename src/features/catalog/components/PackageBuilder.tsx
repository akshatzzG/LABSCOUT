import { Button, Textarea, TextField } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { useZodForm } from '@/lib/forms';

import type { LabOfferRow, LabPackageRow } from '../api/catalog';
import {
  packageFormSchema,
  packageSavingPaise,
  paiseToRupeeInput,
  rupeesToPaise,
  type PackageFormValues,
} from '../schemas';

type Props = {
  offeredTests: LabOfferRow[];
  initial?: LabPackageRow | null;
  isSaving: boolean;
  onSubmit: (values: PackageFormValues) => Promise<void>;
  onCancel?: () => void;
};

export function PackageBuilder({ offeredTests, initial, isSaving, onSubmit, onCancel }: Props) {
  const form = useZodForm(packageFormSchema, {
    name: initial?.package.name ?? '',
    description: initial?.package.description ?? '',
    price: initial ? paiseToRupeeInput(initial.package.price_paise) : '',
    mrp:
      initial?.package.list_price_paise != null
        ? paiseToRupeeInput(initial.package.list_price_paise)
        : '',
    isActive: initial?.package.is_active ?? true,
    homeCollectionAvailable: initial?.package.home_collection_available ?? true,
    testIds: initial?.testIds ?? [],
  });

  const selected = new Set(form.values.testIds);
  const selectedOffers = offeredTests.filter((row) => selected.has(row.test.id));
  const itemised = selectedOffers.reduce((total, row) => total + row.offer.price_paise, 0);
  const packagePrice = rupeesToPaise(form.values.price) ?? 0;
  const saving = packageSavingPaise(itemised, packagePrice);

  function toggle(testId: string, checked: boolean) {
    form.setValue(
      'testIds',
      checked
        ? [...form.values.testIds, testId]
        : form.values.testIds.filter((id) => id !== testId),
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(onSubmit);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Package name"
          required
          value={form.values.name}
          error={form.errors.name}
          onChange={(event) => form.setValue('name', event.target.value)}
        />
        <TextField
          label="Package price (₹)"
          required
          inputMode="decimal"
          value={form.values.price}
          error={form.errors.price}
          onChange={(event) => form.setValue('price', event.target.value)}
        />
        <TextField
          label="MRP (₹)"
          inputMode="decimal"
          hint="Optional. Must be at least the package price."
          value={form.values.mrp}
          error={form.errors.mrp}
          onChange={(event) => form.setValue('mrp', event.target.value)}
        />
      </div>

      <Textarea
        label="Description"
        rows={3}
        value={form.values.description}
        error={form.errors.description}
        onChange={(event) => form.setValue('description', event.target.value)}
      />

      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input
            type="checkbox"
            className="size-4 rounded border-ink-300"
            checked={form.values.isActive}
            onChange={(event) => form.setValue('isActive', event.target.checked)}
          />
          List this package publicly
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input
            type="checkbox"
            className="size-4 rounded border-ink-300"
            checked={form.values.homeCollectionAvailable}
            onChange={(event) => form.setValue('homeCollectionAvailable', event.target.checked)}
          />
          Available for home collection
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-ink-800">Included tests</legend>
        <p className="text-xs text-ink-500">
          Only tests already in this laboratory&apos;s price book can be included.
        </p>

        <div className="max-h-72 overflow-y-auto rounded-lg border border-ink-200 bg-surface">
          {offeredTests.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-ink-500">
              Add tests to the price book first.
            </p>
          ) : (
            offeredTests.map((row) => (
              <label
                key={row.offer.id}
                className="flex items-center justify-between gap-3 border-b border-ink-100 px-3 py-2 text-sm last:border-b-0 hover:bg-ink-50"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-ink-300"
                    checked={selected.has(row.test.id)}
                    onChange={(event) => toggle(row.test.id, event.target.checked)}
                  />
                  <span>
                    <span className="font-medium text-ink-900">{row.test.name}</span>
                    <span className="ml-2 text-xs text-ink-500">{row.categoryName}</span>
                  </span>
                </span>
                <span className="text-sm text-ink-700">{formatPaise(row.offer.price_paise)}</span>
              </label>
            ))
          )}
        </div>

        {form.errors.testIds ? (
          <p role="alert" className="text-xs font-medium text-danger-700">
            {form.errors.testIds}
          </p>
        ) : null}
      </fieldset>

      <div className="rounded-lg border border-ink-200 bg-ink-50 p-4 text-sm">
        <dl className="grid gap-1 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-500">Itemised total</dt>
            <dd className="font-medium text-ink-900">{formatPaise(itemised)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Package price</dt>
            <dd className="font-medium text-ink-900">
              {packagePrice > 0 ? formatPaise(packagePrice) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Customer saving</dt>
            <dd
              className={saving > 0 ? 'font-medium text-success-700' : 'font-medium text-ink-700'}
            >
              {packagePrice <= 0
                ? '—'
                : saving > 0
                  ? formatPaise(saving)
                  : 'No saving at this price'}
            </dd>
          </div>
        </dl>
      </div>

      {form.formError ? (
        <p
          role="alert"
          className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-800"
        >
          {form.formError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={isSaving || form.isSubmitting}>
          {initial ? 'Save package' : 'Create package'}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
