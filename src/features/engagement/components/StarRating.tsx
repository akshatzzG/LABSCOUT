import { useRef } from 'react';

import { cn } from '@/lib/cn';

/** Compact, accessible star display. Input mode renders a keyboard-safe radio group. */
export function StarRating({
  value,
  onChange,
  size = 'md',
  labelledBy,
}: {
  value: number;
  onChange?: (rating: number) => void;
  size?: 'sm' | 'md';
  labelledBy?: string;
}) {
  const isInput = typeof onChange === 'function';
  const starClass = size === 'sm' ? 'size-4' : 'size-6';
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  function move(to: number) {
    const next = Math.min(5, Math.max(1, to));
    onChange?.(next);
    buttons.current[next - 1]?.focus();
    return next;
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, star: number) {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault();
        move(star + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault();
        move(star - 1);
        break;
      case 'Home':
        event.preventDefault();
        move(1);
        break;
      case 'End':
        event.preventDefault();
        move(5);
        break;
      case ' ':
      case 'Enter':
        event.preventDefault();
        onChange?.(star);
        break;
      default:
        break;
    }
  }

  const active = value || 1;

  return (
    <div
      className="inline-flex items-center gap-0.5"
      role={isInput ? 'radiogroup' : 'img'}
      aria-label={isInput ? (labelledBy ? undefined : 'Rating') : `${value} out of 5 stars`}
      aria-labelledby={isInput ? labelledBy : undefined}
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
            ref={(node) => {
              buttons.current[star - 1] = node;
            }}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star === 1 ? '' : 's'}`}
            tabIndex={star === active ? 0 : -1}
            onClick={() => onChange?.(star)}
            onKeyDown={(event) => handleKeyDown(event, star)}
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
