import { Search } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';

import { Input } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { DiagnosticTestSearchResult } from '@/shared/types/database';

import { useSearchDiagnosticTests } from '../hooks';

type Props = {
  existingTestIds: Set<string>;
  disabled?: boolean;
  onSelect: (test: DiagnosticTestSearchResult) => void;
};

const INPUT_ID = 'catalog-test-search';
const LISTBOX_ID = 'catalog-test-results';
const STATUS_ID = 'catalog-test-status';
const optionId = (index: number) => `${LISTBOX_ID}-option-${index}`;

/**
 * Catalogue picker with the ARIA combobox/listbox pattern: the input keeps
 * focus, Arrow keys move a single active option, and Enter selects it. The
 * status node is announced once, whether it is a prompt, a result count or an
 * error.
 */
export function TestSearchCombobox({ existingTestIds, disabled = false, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const results = useSearchDiagnosticTests(query);
  const trimmed = query.trim();
  const options = results.data ?? [];
  const showResults =
    open && trimmed.length >= 2 && !results.isPending && !results.isError && options.length > 0;

  function select(index: number) {
    const test = options[index];
    if (!test || existingTestIds.has(test.id) || disabled) return;
    onSelect(test);
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (!showResults) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => (current + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => (current <= 0 ? options.length - 1 : current - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (activeIndex >= 0) select(activeIndex);
    }
  }

  let status = 'Type at least two characters.';
  let statusRole: 'status' | 'alert' = 'status';
  if (trimmed.length >= 2 && results.isPending) status = 'Searching…';
  else if (trimmed.length >= 2 && results.isError) {
    status = 'The catalogue search failed. Try again.';
    statusRole = 'alert';
  } else if (trimmed.length >= 2 && options.length === 0 && !results.isPending) {
    status = 'No canonical test matches that search.';
  } else if (showResults) {
    status = `${options.length} matching test${options.length === 1 ? '' : 's'}. Use Arrow keys and Enter to add one.`;
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={INPUT_ID} className="text-sm font-medium text-ink-800">
        Add a test from the catalogue
      </label>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
          aria-hidden="true"
        />
        <Input
          id={INPUT_ID}
          role="combobox"
          aria-expanded={showResults}
          aria-controls={showResults ? LISTBOX_ID : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            showResults && activeIndex >= 0 ? optionId(activeIndex) : undefined
          }
          aria-describedby={STATUS_ID}
          className="pl-9"
          placeholder="Search by name or synonym, for example thyroid"
          value={query}
          disabled={disabled}
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      <p id={STATUS_ID} role={statusRole} className="text-xs text-ink-600">
        {status}
      </p>

      {showResults ? (
        <ul
          id={LISTBOX_ID}
          role="listbox"
          aria-label="Matching catalogue tests"
          className="max-h-64 overflow-y-auto rounded-lg border border-ink-200 bg-surface"
        >
          {options.map((test, index) => {
            const alreadyAdded = existingTestIds.has(test.id);
            const unavailable = alreadyAdded || disabled;

            return (
              <li
                key={test.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                aria-disabled={unavailable || undefined}
                onMouseDown={(event) => {
                  event.preventDefault();
                  select(index);
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm',
                  index === activeIndex && 'bg-brand-50',
                  unavailable && 'cursor-not-allowed opacity-50',
                )}
              >
                <span>
                  <span className="font-medium text-ink-900">{test.name}</span>
                  <span className="ml-2 text-xs text-ink-600">{test.category_name}</span>
                </span>
                <span className="text-xs text-ink-600">
                  {alreadyAdded
                    ? 'Already offered'
                    : [test.sample_type, test.report_tat_hours ? `${test.report_tat_hours}h` : null]
                        .filter(Boolean)
                        .join(' · ')}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
