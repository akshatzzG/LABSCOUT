import { useLabConsole } from '@/app/layouts/useLabConsole';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { formatDateTimeIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import { StarRating } from '../components/StarRating';
import { useLabReviews } from '../hooks';

export function LabReviewsPage() {
  const { laboratory } = useLabConsole();
  const reviews = useLabReviews(laboratory.id);

  usePageMeta({
    title: `Reviews · ${laboratory.name}`,
    description: 'Patient reviews for this laboratory.',
    canonicalPath: `/lab/${laboratory.id}/reviews`,
    noindex: true,
  });

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-8">
      <header>
        <h2 className="text-xl font-semibold tracking-tight text-ink-900">Reviews</h2>
        <p className="mt-1 text-sm text-ink-600">
          Rating: <span className="font-medium">{laboratory.rating_avg.toFixed(2)}</span> from{' '}
          {laboratory.rating_count} visible review{laboratory.rating_count === 1 ? '' : 's'}.
        </p>
      </header>

      {reviews.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : reviews.isError ? (
        <ErrorState
          title="We could not load reviews"
          description="Reload to try again."
          onRetry={() => void reviews.refetch()}
        />
      ) : (reviews.data ?? []).length === 0 ? (
        <EmptyState title="No reviews yet" description="Reviews appear after completed bookings." />
      ) : (
        <ul className="flex flex-col gap-3">
          {reviews.data?.map((review) => (
            <li
              key={review.id}
              className="rounded-card border border-ink-200 bg-surface p-4 shadow-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <StarRating value={review.rating} size="sm" />
                  {!review.is_visible ? (
                    <span className="rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-800">
                      Hidden by moderation
                    </span>
                  ) : null}
                </div>
                <span className="text-xs text-ink-500">{review.authorName}</span>
              </div>
              {review.comment ? (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                  {review.comment}
                </p>
              ) : null}
              <p className="mt-2 text-xs text-ink-500">{formatDateTimeIST(review.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
