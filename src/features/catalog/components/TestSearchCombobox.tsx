import { Search } from 'lucide-react';
import { useState } from 'react';

import { Input } from '@/components/ui';
import type { DiagnosticTestSearchResult } from '@/shared/types/database';

import { useSearchDiagnosticTests } from '../hooks';

type Props = {
  existingTestIds: Set<string>;
  disabled?: boolean;
  onSelect: (test: DiagnosticTestSearchResult) => void;
};

export function TestSearchCombobox({ existingTestIds, disabled = false, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const results = useSearchDiagnosticTests(query);
  const trimmed = query.trim();

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="catalog-test-search" className="text-sm font-medium text-ink-800">
        Add a test from the catalogue
      </label>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
          aria-hidden="true"
        />
        <Input
          id="catalog-test-search"
          className="pl-9"
          placeholder="Search by name or synonym, for example thyroid"
          value={query}
          disabled={disabled}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {trimmed.length < 2 ? (
        <p className="text-xs text-ink-500">Type at least two characters.</p>
      ) : results.isPending ? (
        <p className="text-xs text-ink-500">Searching…</p>
      ) : results.isError ? (
        <p className="text-xs text-danger-700">The catalogue search failed. Try again.</p>
      ) : (results.data ?? []).length === 0 ? (
        <p className="text-xs text-ink-500">No canonical test matches that search.</p>
      ) : (
        <ul className="max-h-64 overflow-y-auto rounded-lg border border-ink-200 bg-surface">
          {(results.data ?? []).map((test) => {
            const alreadyAdded = existingTestIds.has(test.id);

            return (
              <li key={test.id} className="border-b border-ink-100 last:border-b-0">
                <button
                  type="button"
                  disabled={alreadyAdded || disabled}
                  onClick={() => {
                    onSelect(test);
                    setQuery('');
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>
                    <span className="font-medium text-ink-900">{test.name}</span>
                    <span className="ml-2 text-xs text-ink-500">{test.category_name}</span>
                  </span>
                  <span className="text-xs text-ink-500">
                    {alreadyAdded
                      ? 'Already offered'
                      : [
                          test.sample_type,
                          test.report_tat_hours ? `${test.report_tat_hours}h` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
