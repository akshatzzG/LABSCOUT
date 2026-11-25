import { cn } from '@/lib/cn';

/** Compact, accessible star display. Input mode renders a real radio group. */
export function StarRating({
  value,
  onChange,
  size = 'md',
}: {
  value: number;
  onChange?: (rating: number) => void;
  size?: 'sm' | 'md';
}) {
  const isInput = typeof onChange === 'function';
  const starClass = size === 'sm' ? 'size-4' : 'size-6';

  return (
    <div
      className="inline-flex items-center gap-0.5"
      role={isInput ? 'radiogroup' : 'img'}
      aria-label={isInput ? 'Rating' : `${value} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        const path = (
          <path
            d="M12 2.5l2.9 6.05 6.6.86-4.83 4.55 1.2 6.54L12 17.36l-5.87 3.14 1.2-6.54L2.5 9.41l6.6-.86L12 2.5z"
            fill={filled ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        );

        if (!isInput) {
          return (
            <svg
              key={star}
              viewBox="0 0 24 24"
              className={cn(starClass, filled ? 'text-amber-500' : 'text-ink-300')}
              aria-hidden="true"
            >
              {path}
            </svg>
          );
        }

        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star === 1 ? '' : 's'}`}
            onClick={() => onChange?.(star)}
            className="rounded p-0.5 text-amber-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <svg viewBox="0 0 24 24" className={starClass} aria-hidden="true">
              {path}
            </svg>
          </button>
        );
      })}
    </div>
  );
}
