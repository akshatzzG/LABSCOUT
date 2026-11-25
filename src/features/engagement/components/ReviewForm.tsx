import { Star } from 'lucide-react';
import { useState } from 'react';

import { Button, Textarea, useToast } from '@/components/ui';
import { toAppError } from '@/lib/errors';

import { engagementErrorDetail } from '../api/engagement';
import { useBookingReview, useSubmitReview } from '../hooks';
import { reviewFormSchema } from '../schemas';

import { StarRating } from './StarRating';

/** Rendered only for a completed booking. The RPC still owns the invariant. */
export function ReviewForm({ bookingId }: { bookingId: string }) {
  const existing = useBookingReview(bookingId);
  const submit = useSubmitReview();
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (existing.isLoading) return null;
  if (existing.data) {
    return (
      <p className="text-sm text-ink-600">
        You rated this visit <span className="font-medium">{existing.data.rating}/5</span>. Thank
        you for the feedback.
      </p>
    );
  }

  async function handleSubmit() {
    setError(null);
    const parsed = reviewFormSchema.safeParse({ rating, comment });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your rating and try again.');
      return;
    }

    try {
      await submit.mutateAsync({
        bookingId,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      });
      toast({ title: 'Review submitted', variant: 'success' });
    } catch (cause) {
      setError(engagementErrorDetail(cause) ?? toAppError(cause).message);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p id="review-rating-label" className="text-sm font-medium text-ink-800">
          How was your visit?
        </p>
        <div className="mt-2">
          <StarRating value={rating} onChange={setRating} labelledBy="review-rating-label" />
        </div>
      </div>
      <Textarea
        label="Comment (optional)"
        value={comment}
        maxLength={2000}
        rows={3}
        onChange={(event) => setComment(event.target.value)}
      />
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {error}
        </p>
      ) : null}
      <div>
        <Button
          size="sm"
          isLoading={submit.isPending}
          disabled={rating === 0}
          onClick={() => void handleSubmit()}
        >
          <Star className="size-4" aria-hidden="true" />
          Submit review
        </Button>
      </div>
    </div>
  );
}
