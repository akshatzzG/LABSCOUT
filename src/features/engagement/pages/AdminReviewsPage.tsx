import { Star } from 'lucide-react';
import { useState } from 'react';

import { Button, EmptyState, ErrorState, Skeleton, Textarea, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { formatDateTimeIST } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';
import { useAllLaboratories } from '@/features/labs/hooks';

import { StarRating } from '../components/StarRating';
import { engagementErrorDetail } from '../api/engagement';
import { useLabReviews, useModerateReview } from '../hooks';

export function AdminReviewsPage() {
  const labs = useAllLaboratories();
  const [labId, setLabId] = useState('');
  const reviews = useLabReviews(labId || undefined);
  const moderate = useModerateReview();
  const { toast } = useToast();

  const [hidden, setHidden] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  usePageMeta({
    title: 'Reviews · Admin',
    description: 'Moderate patient reviews.',
    canonicalPath: '/admin/reviews',
    noindex: true,
  });

  async function handleModerate(reviewId: string, visible: boolean) {
    setError(null);
    if (!visible && note.trim().length < 10) {
      setError('Give a reason of at least 10 characters before hiding a review.');
      return;
    }

    try {
      await moderate.mutateAsync({ reviewId, visible, note });
      setHidden(null);
      setNote('');
      toast({ title: visible ? 'Review restored' : 'Review hidden', variant: 'success' });
    } catch (cause) {
      setError(engagementErrorDetail(cause) ?? toAppError(cause).message);
    }
  }

  return (
    <div className="container-page flex max-w-4xl flex-col gap-5 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Review moderation</h1>
        <p className="mt-1 text-sm text-ink-600">
          Hiding a review removes it from public feeds and from the laboratory rating. The author is
          notified with your reason.
        </p>
      </header>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="review-lab" className="text-sm font-medium text-ink-800">
          Laboratory
        </label>
        <select
          id="review-lab"
          value={labId}
          onChange={(event) => setLabId(event.target.value)}
          className="h-11 max-w-md rounded-lg border border-ink-200 bg-surface px-3 text-sm text-ink-900"
        >
          <option value="">Choose a laboratory</option>
          {(labs.data ?? []).map((laboratory) => (
            <option key={laboratory.id} value={laboratory.id}>
              {laboratory.name}
            </option>
          ))}
        </select>
      </div>

      {!labId ? (
        <EmptyState title="Choose a laboratory" description="Reviews load once you pick one." />
      ) : reviews.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : reviews.isError ? (
        <ErrorState
          title="We could not load reviews"
          description="Reload to try again."
          onRetry={() => void reviews.refetch()}
        />
      ) : (reviews.data ?? []).length === 0 ? (
        <EmptyState
          icon={Star}
          title="No reviews"
          description="This laboratory has no reviews yet."
        />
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
                      Hidden
                    </span>
                  ) : null}
                </div>
                <span className="text-xs text-ink-500">{formatDateTimeIST(review.created_at)}</span>
              </div>
              {review.comment ? (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                  {review.comment}
                </p>
              ) : null}

              <div className="mt-4 border-t border-ink-100 pt-3">
                {hidden === review.id ? (
                  <div className="flex max-w-lg flex-col gap-3">
                    <Textarea
                      label="Reason"
                      value={note}
                      rows={2}
                      maxLength={500}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {error ? (
                      <p role="alert" className="text-xs font-medium text-danger-700">
                        {error}
                      </p>
                    ) : null}
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        isLoading={moderate.isPending}
                        onClick={() => void handleModerate(review.id, false)}
                      >
                        Confirm hiding
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setHidden(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : review.is_visible ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Hide review by ${review.authorName}`}
                    onClick={() => {
                      setHidden(review.id);
                      setNote('');
                      setError(null);
                    }}
                  >
                    Hide review
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    isLoading={moderate.isPending}
                    aria-label={`Restore review by ${review.authorName}`}
                    onClick={() => void handleModerate(review.id, true)}
                  >
                    Restore review
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
