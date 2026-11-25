import { describe, expect, it } from 'vitest';

import {
  complaintFormSchema,
  complaintResolutionSchema,
  mfaCodeSchema,
  moderationSchema,
  reviewFormSchema,
  staffInviteSchema,
  toComplaintPayload,
} from './schemas';

describe('engagement form schemas', () => {
  it('accepts a review with a rating and short comment', () => {
    expect(reviewFormSchema.safeParse({ rating: 5, comment: 'Great service.' }).success).toBe(true);
    expect(reviewFormSchema.safeParse({ rating: 0, comment: '' }).success).toBe(false);
  });

  it('requires a detailed complaint and builds a null-safe payload', () => {
    const valid = complaintFormSchema.safeParse({
      subject: 'Bill did not match quote',
      description: 'The amount charged at the desk was higher than the published price.',
      laboratoryId: '',
      bookingId: '',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(toComplaintPayload(valid.data)).toEqual({
        p_payload: {
          subject: 'Bill did not match quote',
          description: 'The amount charged at the desk was higher than the published price.',
          laboratory_id: null,
          booking_id: null,
        },
      });
    }

    expect(
      complaintFormSchema.safeParse({
        subject: 'Short',
        description: 'Too short',
        laboratoryId: '',
        bookingId: '',
      }).success,
    ).toBe(false);
  });

  it('requires a reason to hide a review and a resolution to close a complaint', () => {
    expect(
      moderationSchema.safeParse({ visible: false, note: 'Offensive content removed' }).success,
    ).toBe(true);
    expect(moderationSchema.safeParse({ visible: false, note: 'no' }).success).toBe(false);
    expect(moderationSchema.safeParse({ visible: true, note: '' }).success).toBe(true);

    expect(
      complaintResolutionSchema.safeParse({
        status: 'resolved',
        resolution: 'Refunded the difference to the patient.',
      }).success,
    ).toBe(true);
    expect(
      complaintResolutionSchema.safeParse({ status: 'resolved', resolution: 'done' }).success,
    ).toBe(false);
    expect(
      complaintResolutionSchema.safeParse({ status: 'under_review', resolution: '' }).success,
    ).toBe(true);
  });

  it('only permits manager or staff invitations and 6-digit MFA codes', () => {
    expect(staffInviteSchema.safeParse({ email: 'staff@example.com', role: 'staff' }).success).toBe(
      true,
    );
    expect(staffInviteSchema.safeParse({ email: 'owner@example.com', role: 'owner' }).success).toBe(
      false,
    );
    expect(mfaCodeSchema.safeParse('123456').success).toBe(true);
    expect(mfaCodeSchema.safeParse('12 45 56').success).toBe(false);
  });
});
