import { Search, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import { Button, Input } from '@/components/ui';

type SearchFieldProps = {
  label: string;
  initialValue?: string;
  placeholder?: string;
  hint?: string;
  onSubmit: (value: string) => void;
};

/**
 * Search box with an explicit submit step.
 *
 * Typing does not fire a request per keystroke: the query only changes when the
 * form is submitted, which keeps the URL shareable and the RPC count low.
 */
export function SearchField({
  label,
  initialValue = '',
  placeholder,
  hint,
  onSubmit,
}: SearchFieldProps) {
  const id = useId();
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  function submit(next: string) {
    const trimmed = next.trim();
    setValue(trimmed);
    onSubmit(trimmed);
  }

  return (
    <form
      role="search"
      className="flex w-full flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit(value);
      }}
    >
      <label htmlFor={id} className="text-sm font-medium text-ink-800">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <span className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <Input
            id={id}
            type="search"
            value={value}
            placeholder={placeholder}
            className="pl-9 pr-10"
            autoComplete="off"
            onChange={(event) => setValue(event.target.value)}
          />
          {value ? (
            <button
              type="button"
              onClick={() => submit('')}
              className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              aria-label="Clear search"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </span>
        <Button type="submit" className="sm:w-auto">
          Search
        </Button>
      </div>
      {hint ? <p className="text-xs text-ink-500">{hint}</p> : null}
    </form>
  );
}
