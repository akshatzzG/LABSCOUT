import { FlaskConical, Search as SearchIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';

import { EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { usePageMeta } from '@/lib/seo';

import { LaboratoryCard } from '../components/LaboratoryCard';
import { SearchField } from '../components/SearchField';
import { TestSummaryCard } from '../components/TestSummaryCard';
import { useLaboratorySearch, useTestSummaries } from '../hooks';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const hasQuery = query.length > 0;

  const tests = useTestSummaries(query, 6, hasQuery);
  const laboratories = useLaboratorySearch({ query, limit: 6, sort: 'rating' });

  const testItems = tests.data ?? [];
  const laboratoryItems = laboratories.data ?? [];
  const testTotal = testItems[0]?.total_count ?? 0;

  usePageMeta({
    title: hasQuery ? `Search results for “${query}”` : 'Search tests and laboratories',
    description:
      'Search standardized diagnostic tests and verified laboratories in Indore, then compare published prices.',
    canonicalPath: '/search',
    noindex: hasQuery,
  });

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-brand-700">Search</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
          Find a test or a laboratory
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">
          One search covers the canonical test catalogue and the verified laboratory directory. Test
          results lead to a price comparison; laboratory results lead to the full profile.
        </p>
      </header>

      <div className="max-w-3xl rounded-card border border-ink-200 bg-surface p-4 shadow-card sm:p-5">
        <SearchField
          label="Search tests and laboratories"
          initialValue={query}
          placeholder="CBC, thyroid, Vijay Nagar…"
          hint="Press Enter to search. Spelling mistakes in test names are tolerated."
          onSubmit={(next) => {
            if (next) {
              setParams({ q: next }, { replace: true });
            } else {
              setParams({}, { replace: true });
            }
          }}
        />
      </div>

      {!hasQuery ? (
        <div className="flex flex-col gap-4 rounded-card border border-ink-200 bg-surface p-6">
          <h2 className="text-lg font-semibold text-ink-900">Not sure where to start?</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-600">
            Browse the full test directory to see price ranges, or open the laboratory directory to
            compare areas, ratings and home collection.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/tests"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800"
            >
              <FlaskConical className="size-4" aria-hidden="true" />
              Browse tests
            </Link>
            <Link
              to="/laboratories"
              className="inline-flex items-center gap-2 rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-800 hover:bg-ink-50"
            >
              <SearchIcon className="size-4" aria-hidden="true" />
              Browse laboratories
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-10">
          <section aria-labelledby="search-tests-heading" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="search-tests-heading" className="text-xl font-semibold text-ink-900">
                Tests
              </h2>
              {testTotal > 0 ? (
                <Link
                  to={`/tests?q=${encodeURIComponent(query)}`}
                  className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  See all {testTotal} matching tests
                </Link>
              ) : null}
            </div>

            {tests.isLoading ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : tests.isError ? (
              <ErrorState
                title="Test search failed"
                description="Laboratory results may still be available below."
                onRetry={() => void tests.refetch()}
              />
            ) : testItems.length === 0 ? (
              <EmptyState
                icon={FlaskConical}
                title="No matching test"
                description="Try a shorter test name or a common abbreviation such as CBC or TSH."
              />
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {testItems.map((test) => (
                  <TestSummaryCard key={test.diagnostic_test_id} test={test} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="search-labs-heading" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="search-labs-heading" className="text-xl font-semibold text-ink-900">
                Laboratories
              </h2>
              {laboratoryItems.length > 0 ? (
                <Link
                  to={`/laboratories?q=${encodeURIComponent(query)}`}
                  className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  See all matching laboratories
                </Link>
              ) : null}
            </div>

            {laboratories.isLoading ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : laboratories.isError ? (
              <ErrorState
                title="Laboratory search failed"
                description="The request failed. Retry to load the laboratory matches."
                onRetry={() => void laboratories.refetch()}
              />
            ) : laboratoryItems.length === 0 ? (
              <EmptyState
                icon={SearchIcon}
                title="No matching laboratory"
                description="Try an area name, a pincode, or part of the laboratory name."
              />
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {laboratoryItems.map((laboratory) => (
                  <LaboratoryCard
                    key={laboratory.id}
                    laboratory={laboratory}
                    showDistance={false}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
