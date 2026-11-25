import { z } from 'zod';

/**
 * Shared engagement validation (ADR-012).
 *
 * These schemas validate forms and shape RPC payloads. The database re-checks
 * every invariant — these rules exist to give immediate, actionable feedback
 * and never to replace the server's decision.
 */

export const reviewFormSchema = z.object({
  rating: z.number().int().min(1, 'Choose a star rating.').max(5),
  comment: z.string().trim().max(2000, 'Use 2000 characters or fewer.'),
});

export type ReviewFormValues = z.infer<typeof reviewFormSchema>;

export const complaintFormSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(5, 'Give a short subject of at least 5 characters.')
    .max(200, 'Use 200 characters or fewer.'),
  description: z
    .string()
    .trim()
    .min(20, 'Describe what happened in at least 20 characters.')
    .max(4000, 'Use 4000 characters or fewer.'),
  laboratoryId: z.string().uuid().or(z.literal('')),
  bookingId: z.string().uuid().or(z.literal('')),
});

export type ComplaintFormValues = z.infer<typeof complaintFormSchema>;

/** Builds the RPC payload. Empty optional selectors become null. */
export function toComplaintPayload(values: ComplaintFormValues): {
  p_payload: {
    subject: string;
    description: string;
    laboratory_id: string | null;
    booking_id: string | null;
  };
} {
  return {
    p_payload: {
      subject: values.subject,
      description: values.description,
      laboratory_id: values.laboratoryId || null,
      booking_id: values.bookingId || null,
    },
  };
}

export const moderationSchema = z
  .object({
    visible: z.boolean(),
    note: z.string().trim().max(500, 'Use 500 characters or fewer.'),
  })
  .superRefine((values, ctx) => {
    if (!values.visible && values.note.length < 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'Give a reason of at least 10 characters before hiding a review.',
      });
    }
  });

export type ModerationValues = z.infer<typeof moderationSchema>;

export const complaintResolutionSchema = z
  .object({
    status: z.enum(['under_review', 'resolved', 'dismissed']),
    resolution: z.string().trim().max(1000, 'Use 1000 characters or fewer.'),
  })
  .superRefine((values, ctx) => {
    if (values.status !== 'under_review' && values.resolution.length < 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['resolution'],
        message: 'Write a resolution of at least 10 characters.',
      });
    }
  });

export type ComplaintResolutionValues = z.infer<typeof complaintResolutionSchema>;

export const staffInviteSchema = z.object({
  email: z.email('Enter a valid email address.').max(254),
  role: z.enum(['manager', 'staff']),
});

export type StaffInviteValues = z.infer<typeof staffInviteSchema>;

export const mfaCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.');
