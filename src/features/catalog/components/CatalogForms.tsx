import { Button, Textarea, TextField } from '@/components/ui';
import { useZodForm } from '@/lib/forms';
import type { TestCategory } from '@/shared/types/database';

import type { CanonicalTestRow } from '../api/catalog';
import {
  canonicalTestFormSchema,
  categoryFormSchema,
  type CanonicalTestFormValues,
  type CategoryFormValues,
} from '../schemas';

const SELECT_CLASS =
  'h-11 w-full rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900 shadow-xs focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20';

type CategoryFormProps = {
  initial?: TestCategory | null;
  isSaving: boolean;
  onSubmit: (values: CategoryFormValues) => Promise<void>;
  onCancel: () => void;
};

export function CategoryForm({ initial, isSaving, onSubmit, onCancel }: CategoryFormProps) {
  const form = useZodForm(categoryFormSchema, {
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    sortOrder: String(initial?.sort_order ?? 100),
    isActive: initial?.is_active ?? true,
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(onSubmit);
      }}
    >
      <TextField
        label="Category name"
        required
        value={form.values.name}
        error={form.errors.name}
        onChange={(event) => form.setValue('name', event.target.value)}
      />
      <TextField
        label="Sort order"
        required
        inputMode="numeric"
        hint="Lower numbers appear first."
        value={form.values.sortOrder}
        error={form.errors.sortOrder}
        onChange={(event) => form.setValue('sortOrder', event.target.value)}
      />
      <Textarea
        label="Description"
        rows={2}
        value={form.values.description}
        error={form.errors.description}
        onChange={(event) => form.setValue('description', event.target.value)}
      />
      <label className="flex items-center gap-2 text-sm text-ink-800">
        <input
          type="checkbox"
          className="size-4 rounded border-ink-300"
          checked={form.values.isActive}
          onChange={(event) => form.setValue('isActive', event.target.checked)}
        />
        Active
      </label>

      {form.formError ? (
        <p role="alert" className="text-sm text-danger-700">
          {form.formError}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" size="sm" isLoading={isSaving || form.isSubmitting}>
          {initial ? 'Save category' : 'Create category'}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type CanonicalTestFormProps = {
  categories: TestCategory[];
  initial?: CanonicalTestRow | null;
  isSaving: boolean;
  onSubmit: (values: CanonicalTestFormValues) => Promise<void>;
  onCancel: () => void;
};

export function CanonicalTestForm({
  categories,
  initial,
  isSaving,
  onSubmit,
  onCancel,
}: CanonicalTestFormProps) {
  const form = useZodForm(canonicalTestFormSchema, {
    categoryId: initial?.category_id ?? categories[0]?.id ?? '',
    name: initial?.name ?? '',
    shortName: initial?.short_name ?? '',
    aliases: (initial?.aliases ?? []).join(', '),
    description: initial?.description ?? '',
    sampleType: initial?.sample_type ?? '',
    container: initial?.container ?? '',
    fastingRequired: initial?.fasting_required ?? false,
    fastingHours: String(initial?.fasting_hours ?? 12),
    reportTatHours: initial?.report_tat_hours ? String(initial.report_tat_hours) : '',
    isActive: initial?.is_active ?? true,
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(onSubmit);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="test-category" className="text-sm font-medium text-ink-800">
            Category
          </label>
          <select
            id="test-category"
            className={SELECT_CLASS}
            value={form.values.categoryId}
            onChange={(event) => form.setValue('categoryId', event.target.value)}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.is_active ? '' : ' (inactive)'}
              </option>
            ))}
          </select>
          {form.errors.categoryId ? (
            <p className="text-xs font-medium text-danger-700">{form.errors.categoryId}</p>
          ) : null}
        </div>

        <TextField
          label="Test name"
          required
          value={form.values.name}
          error={form.errors.name}
          onChange={(event) => form.setValue('name', event.target.value)}
        />
        <TextField
          label="Short name"
          value={form.values.shortName}
          error={form.errors.shortName}
          onChange={(event) => form.setValue('shortName', event.target.value)}
        />
        <TextField
          label="Aliases"
          hint="Comma separated. Used by search."
          value={form.values.aliases}
          error={form.errors.aliases}
          onChange={(event) => form.setValue('aliases', event.target.value)}
        />
        <TextField
          label="Sample type"
          value={form.values.sampleType}
          error={form.errors.sampleType}
          onChange={(event) => form.setValue('sampleType', event.target.value)}
        />
        <TextField
          label="Container"
          value={form.values.container}
          error={form.errors.container}
          onChange={(event) => form.setValue('container', event.target.value)}
        />
        <TextField
          label="Typical turnaround (hours)"
          inputMode="numeric"
          value={form.values.reportTatHours}
          error={form.errors.reportTatHours}
          onChange={(event) => form.setValue('reportTatHours', event.target.value)}
        />
      </div>

      <Textarea
        label="Description"
        rows={2}
        value={form.values.description}
        error={form.errors.description}
        onChange={(event) => form.setValue('description', event.target.value)}
      />

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input
            type="checkbox"
            className="size-4 rounded border-ink-300"
            checked={form.values.fastingRequired}
            onChange={(event) => form.setValue('fastingRequired', event.target.checked)}
          />
          Fasting required
        </label>

        {form.values.fastingRequired ? (
          <TextField
            label="Fasting hours"
            inputMode="numeric"
            containerClassName="w-40"
            value={form.values.fastingHours}
            error={form.errors.fastingHours}
            onChange={(event) => form.setValue('fastingHours', event.target.value)}
          />
        ) : null}

        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input
            type="checkbox"
            className="size-4 rounded border-ink-300"
            checked={form.values.isActive}
            onChange={(event) => form.setValue('isActive', event.target.checked)}
          />
          Active
        </label>
      </div>

      {form.formError ? (
        <p role="alert" className="text-sm text-danger-700">
          {form.formError}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" size="sm" isLoading={isSaving || form.isSubmitting}>
          {initial ? 'Save test' : 'Create test'}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
