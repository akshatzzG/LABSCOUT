import { useState } from 'react';

import { Button } from '@/components/ui';
import type { LabOperatingHours } from '@/shared/types/database';

import { operatingHoursSchema, WEEKDAYS, type OperatingDay } from '../schemas';

function initialDays(hours: LabOperatingHours[]): OperatingDay[] {
  const byDay = new Map(hours.map((row) => [row.day_of_week, row]));

  return WEEKDAYS.map(({ value }) => {
    const row = byDay.get(value);
    return {
      dayOfWeek: value,
      isClosed: row ? row.is_closed : value === 0,
      opensAt: row?.opens_at?.slice(0, 5) ?? '09:00',
      closesAt: row?.closes_at?.slice(0, 5) ?? '18:00',
    };
  });
}

/**
 * Weekly schedule editor.
 *
 * Closed days keep their times in the form but send nulls, so reopening a day
 * does not force the owner to retype the hours.
 */
export function LabHoursForm({
  hours,
  isSaving,
  onSave,
}: {
  hours: LabOperatingHours[];
  isSaving: boolean;
  onSave: (days: OperatingDay[]) => Promise<void>;
}) {
  const [days, setDays] = useState<OperatingDay[]>(() => initialDays(hours));
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateDay(index: number, patch: Partial<OperatingDay>) {
    setDays((current) =>
      current.map((day, position) => (position === index ? { ...day, ...patch } : day)),
    );
    setError(null);
  }

  async function handleSubmit() {
    const parsed = operatingHoursSchema.safeParse(days);

    if (!parsed.success) {
      const nextRowErrors: Record<number, string> = {};
      for (const issue of parsed.error.issues) {
        const index = issue.path[0];
        if (typeof index === 'number' && !(index in nextRowErrors)) {
          nextRowErrors[index] = issue.message;
        }
      }
      setRowErrors(nextRowErrors);
      setError('Check the highlighted days.');
      return;
    }

    setRowErrors({});
    setError(null);
    setIsSubmitting(true);
    try {
      await onSave(parsed.data);
    } catch {
      // The page surfaces the mutation error; this form only owns validation.
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
    >
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
        >
          {error}
        </p>
      ) : null}

      <div className="divide-y divide-ink-200 rounded-lg border border-ink-200">
        {days.map((day, index) => {
          const weekday = WEEKDAYS[index]!;
          return (
            <div
              key={day.dayOfWeek}
              className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center"
            >
              <label className="flex w-40 shrink-0 items-center gap-2 text-sm font-medium text-ink-800">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-700"
                  checked={!day.isClosed}
                  onChange={(event) => updateDay(index, { isClosed: !event.target.checked })}
                />
                {weekday.label}
              </label>

              {day.isClosed ? (
                <p className="text-sm text-ink-500">Closed</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-sm text-ink-600">
                    <span className="sr-only">{weekday.label} opening time</span>
                    <input
                      type="time"
                      required
                      value={day.opensAt}
                      aria-invalid={Boolean(rowErrors[index])}
                      className="rounded-lg border border-ink-300 bg-surface px-2 py-1.5 text-sm"
                      onChange={(event) => updateDay(index, { opensAt: event.target.value })}
                    />
                  </label>
                  <span className="text-sm text-ink-500">to</span>
                  <label className="flex items-center gap-2 text-sm text-ink-600">
                    <span className="sr-only">{weekday.label} closing time</span>
                    <input
                      type="time"
                      required
                      value={day.closesAt}
                      aria-invalid={Boolean(rowErrors[index])}
                      className="rounded-lg border border-ink-300 bg-surface px-2 py-1.5 text-sm"
                      onChange={(event) => updateDay(index, { closesAt: event.target.value })}
                    />
                  </label>
                </div>
              )}

              {rowErrors[index] ? (
                <p role="alert" className="text-xs font-medium text-danger-700 sm:ml-2">
                  {rowErrors[index]}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="text-xs leading-relaxed text-ink-500">
        Times are India Standard Time. Booking slots are generated from these windows from M6.
      </p>

      <div>
        <Button type="submit" isLoading={isSaving || isSubmitting}>
          Save schedule
        </Button>
      </div>
    </form>
  );
}
