import { useState } from 'react';
import { Link } from 'react-router';

import { Badge, Button, EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import type { TestCategory } from '@/shared/types/database';

import { CanonicalTestForm, CategoryForm } from '../../components/CatalogForms';
import type { CanonicalTestRow } from '../../api/catalog';
import {
  useCanonicalTests,
  useCategories,
  useCreateCanonicalTest,
  useCreateCategory,
  useMergeDiagnosticTests,
  useUpdateCanonicalTest,
  useUpdateCategory,
} from '../../hooks';
import type { CanonicalTestFormValues, CategoryFormValues } from '../../schemas';

const SELECT_CLASS =
  'h-11 w-full rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900 shadow-xs focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20';

export function AdminCatalogPage() {
  const { toast } = useToast();
  const categories = useCategories();
  const tests = useCanonicalTests();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const createTest = useCreateCanonicalTest();
  const updateTest = useUpdateCanonicalTest();
  const mergeTests = useMergeDiagnosticTests();

  const [categoryEditing, setCategoryEditing] = useState<TestCategory | 'new' | null>(null);
  const [testEditing, setTestEditing] = useState<CanonicalTestRow | 'new' | null>(null);
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');

  const activeTests = (tests.data ?? []).filter((test) => test.is_active);

  async function submitCategory(values: CategoryFormValues) {
    try {
      if (categoryEditing === 'new') {
        await createCategory.mutateAsync(values);
        toast({ title: 'Category created', variant: 'success' });
      } else if (categoryEditing) {
        await updateCategory.mutateAsync({ id: categoryEditing.id, values });
        toast({ title: 'Category saved', variant: 'success' });
      }
      setCategoryEditing(null);
    } catch (error) {
      toast({
        title: 'The category was not saved',
        description: toAppError(error).message,
        variant: 'error',
      });
      throw error;
    }
  }

  async function submitTest(values: CanonicalTestFormValues) {
    try {
      if (testEditing === 'new') {
        await createTest.mutateAsync(values);
        toast({ title: 'Test created', variant: 'success' });
      } else if (testEditing) {
        await updateTest.mutateAsync({ id: testEditing.id, values });
        toast({ title: 'Test saved', variant: 'success' });
      }
      setTestEditing(null);
    } catch (error) {
      toast({
        title: 'The test was not saved',
        description: toAppError(error).message,
        variant: 'error',
      });
      throw error;
    }
  }

  async function merge() {
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) {
      toast({
        title: 'Choose two different tests',
        description: 'The source test is deactivated after its data moves to the target.',
        variant: 'error',
      });
      return;
    }

    try {
      await mergeTests.mutateAsync({ source: mergeSource, target: mergeTarget });
      toast({ title: 'Tests merged', variant: 'success' });
      setMergeSource('');
      setMergeTarget('');
    } catch (error) {
      toast({
        title: 'The merge failed',
        description: toAppError(error).message,
        variant: 'error',
      });
    }
  }

  return (
    <div className="container-page flex max-w-6xl flex-col gap-8 py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Canonical catalog</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-600">
            One identity per real-world test, shared by every laboratory. Deactivate a test rather
            than deleting it; existing price books and bookings keep their history. Merge duplicates
            to repoint laboratory offers and package items atomically.
          </p>
        </div>
        <Link
          to="/admin/labs"
          className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Laboratories
        </Link>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink-900">Categories</h2>
          <Button size="sm" variant="secondary" onClick={() => setCategoryEditing('new')}>
            New category
          </Button>
        </div>

        {categoryEditing ? (
          <div className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h3 className="mb-3 text-base font-semibold text-ink-900">
              {categoryEditing === 'new' ? 'New category' : `Edit ${categoryEditing.name}`}
            </h3>
            <CategoryForm
              key={categoryEditing === 'new' ? 'new' : categoryEditing.id}
              initial={categoryEditing === 'new' ? null : categoryEditing}
              isSaving={createCategory.isPending || updateCategory.isPending}
              onSubmit={submitCategory}
              onCancel={() => setCategoryEditing(null)}
            />
          </div>
        ) : null}

        {categories.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : categories.isError ? (
          <ErrorState
            title="We could not load the categories"
            onRetry={() => void categories.refetch()}
          />
        ) : (categories.data ?? []).length === 0 ? (
          <EmptyState
            title="No categories yet"
            description="Create the first category before adding canonical tests."
          />
        ) : (
          <ul className="divide-y divide-ink-100 rounded-card border border-ink-200 bg-surface">
            {(categories.data ?? []).map((category) => (
              <li
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink-900">{category.name}</p>
                    {category.is_active ? (
                      <Badge tone="success">Active</Badge>
                    ) : (
                      <Badge tone="neutral">Inactive</Badge>
                    )}
                  </div>
                  <p className="text-xs text-ink-500">
                    {category.slug} · sort {category.sort_order}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setCategoryEditing(category)}>
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink-900">Tests</h2>
          <Button
            size="sm"
            variant="secondary"
            disabled={(categories.data ?? []).length === 0}
            onClick={() => setTestEditing('new')}
          >
            New test
          </Button>
        </div>

        {testEditing ? (
          <div className="rounded-card border border-ink-200 bg-surface p-5 shadow-card">
            <h3 className="mb-3 text-base font-semibold text-ink-900">
              {testEditing === 'new' ? 'New canonical test' : `Edit ${testEditing.name}`}
            </h3>
            <CanonicalTestForm
              key={testEditing === 'new' ? 'new' : testEditing.id}
              categories={categories.data ?? []}
              initial={testEditing === 'new' ? null : testEditing}
              isSaving={createTest.isPending || updateTest.isPending}
              onSubmit={submitTest}
              onCancel={() => setTestEditing(null)}
            />
          </div>
        ) : null}

        {tests.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : tests.isError ? (
          <ErrorState title="We could not load the tests" onRetry={() => void tests.refetch()} />
        ) : (tests.data ?? []).length === 0 ? (
          <EmptyState title="No canonical tests yet" description="Create the first test." />
        ) : (
          <ul className="divide-y divide-ink-100 rounded-card border border-ink-200 bg-surface">
            {(tests.data ?? []).map((test) => (
              <li
                key={test.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-ink-900">{test.name}</p>
                    {test.is_active ? (
                      <Badge tone="success">Active</Badge>
                    ) : (
                      <Badge tone="neutral">Inactive</Badge>
                    )}
                    {test.fasting_required ? <Badge tone="warning">Fasting</Badge> : null}
                  </div>
                  <p className="text-xs text-ink-500">
                    {test.categoryName} · {test.sample_type ?? 'sample not set'}
                    {test.report_tat_hours ? ` · ${test.report_tat_hours}h` : ''}
                    {test.aliases.length > 0 ? ` · ${test.aliases.join(', ')}` : ''}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setTestEditing(test)}>
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Merge duplicate tests</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            Move every laboratory offer and package item from the source to the target, then
            deactivate the source. Booking history keeps its name snapshot, so past bookings are
            unaffected.
          </p>
        </div>

        <div className="grid gap-3 rounded-card border border-ink-200 bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="flex flex-col gap-1.5 text-sm text-ink-800">
            Source (will be deactivated)
            <select
              className={SELECT_CLASS}
              value={mergeSource}
              onChange={(event) => setMergeSource(event.target.value)}
            >
              <option value="">Choose a test</option>
              {activeTests.map((test) => (
                <option key={test.id} value={test.id}>
                  {test.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm text-ink-800">
            Target (kept)
            <select
              className={SELECT_CLASS}
              value={mergeTarget}
              onChange={(event) => setMergeTarget(event.target.value)}
            >
              <option value="">Choose a test</option>
              {activeTests.map((test) => (
                <option key={test.id} value={test.id}>
                  {test.name}
                </option>
              ))}
            </select>
          </label>

          <Button
            variant="danger"
            isLoading={mergeTests.isPending}
            disabled={!mergeSource || !mergeTarget}
            onClick={() => void merge()}
          >
            Merge
          </Button>
        </div>
      </section>
    </div>
  );
}
