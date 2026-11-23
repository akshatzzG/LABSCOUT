import { FlaskConical } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';

import { EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

import { SearchField } from '../components/SearchField';
import { TestSummaryCard } from '../components/TestSummaryCard';
import { useInfiniteTestSummaries, useTestCategories } from '../hooks';
import { parseTestFilters, toTestParams } from '../searchParams';

export function TestsPage() {
  const [params, setParams] = useSearchParams();
  const filters = parseTestFilters(params);
  const categories = useTestCategories();
  const tests = useInfiniteTestSummaries(filters.q, filters.category);
  const pages = tests.data?.pages ?? [];
  const items = pages.flat();
  const total = pages[0]?.[0]?.total_count ?? 0;
  const selectedCategory = categories.data?.find((row) => row.id === filters.category);

  usePageMeta({
    title: selectedCategory
      ? `${selectedCategory.name} tests in Indore`
      : 'Diagnostic tests and prices in Indore',
    description:
      'Browse standardized diagnostic tests, compare published prices from verified Indore laboratories, and see which laboratories offer home collection.',
    canonicalPath: '/tests',
    noindex: Boolean(filters.q || filters.category),
  });

  function update(patch: Partial<typeof filters>) {
    const next = { ...filters, ...patch };
    setParams(toTestParams(next), { replace: true });
  }

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-brand-700">Test directory</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
          Diagnostic tests in Indore
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">
          Every laboratory prices the same canonical test, so a comparison is like for like. Search
          by test name or a common abbreviation such as CBC, HbA1c or TSH.
        </p>
      </header>

      <div className="grid gap-4 rounded-card border border-ink-200 bg-surface p-4 shadow-card sm:p-5 lg:grid-cols-[1fr_16rem] lg:items-end">
        <SearchField
          label="Search tests"
          initialValue={filters.q}
          placeholder="CBC, thyroid, vitamin D…"
          hint="Spelling mistakes are tolerated. Press Enter to search."
          onSubmit={(q) => update({ q })}
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="test-category" className="text-sm font-medium text-ink-800">
            Category
          </label>
          <select
            id="test-category"
            value={filters.category}
            onChange={(event) => update({ category: event.target.value })}
            className="h-11 w-full rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900 shadow-xs focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
          >
            <option value="">All categories</option>
            {(categories.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tests.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-52 w-full" />
          ))}
        </div>
      ) : tests.isError ? (
        <ErrorState
          title="We could not load the test directory"
          description="The request failed. Reload to try again."
          onRetry={() => void tests.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title={filters.q ? 'No test matches that search' : 'No tests listed yet'}
          description={
            filters.q
              ? 'Try a shorter name or a common abbreviation, or clear the search to browse every test.'
              : 'Tests appear once a verified laboratory publishes a price for them.'
          }
        />
      ) : (
        <section aria-labelledby="test-results-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="test-results-heading" className="text-lg font-semibold text-ink-900">
              {filters.q ? `Results for “${filters.q}”` : 'All listed tests'}
            </h2>
            <p className="text-sm text-ink-500" aria-live="polite">
              {total} {total === 1 ? 'test' : 'tests'}
            </p>
          </div>

          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((test) => (
              <TestSummaryCard key={test.diagnostic_test_id} test={test} />
            ))}
          </ul>

          {tests.hasNextPage ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => void tests.fetchNextPage()}
                disabled={tests.isFetchingNextPage}
                className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-800 transition-colors hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {tests.isFetchingNextPage ? 'Loading…' : 'Show more tests'}
              </button>
            </div>
          ) : null}
        </section>
      )}

      <p className="text-xs leading-relaxed text-ink-500">
        Prices are published by each laboratory and can change. LabScout does not perform tests,
        interpret reports, or provide medical advice. Booking requests are not open yet — contact a
        laboratory from its profile to book directly.
      </p>

      <p>
        <Link
          to="/laboratories"
          className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          Browse laboratories instead
        </Link>
      </p>
    </div>
  );
}
