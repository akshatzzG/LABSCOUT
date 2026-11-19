import { z } from 'zod';

import type { DocumentType, LaboratoryStatus, VerificationStatus } from '@/shared/types/database';

/**
 * Laboratory onboarding validation.
 *
 * Formats are enforced by database constraints as well; these schemas exist so
 * the form can name the field that is wrong before a round trip. The RPCs are
 * still the authority, including for rules that depend on the row (required
 * documents depend on whether a GSTIN was supplied).
 */

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/;
const PINCODE_PATTERN = /^[1-9][0-9]{5}$/;
const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const optionalTrimmed = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === '' ? undefined : value))
    .optional();

const requiredPhone = z
  .string()
  .trim()
  .min(1, 'Enter a contact number.')
  .refine(
    (value) => /^\+?[0-9]{10,15}$/.test(value),
    'Enter a 10 to 15 digit number, optionally prefixed with +91.',
  );

const requiredEmail = z
  .string()
  .trim()
  .min(1, 'Enter an email address.')
  .pipe(z.email('Enter a valid email address.'))
  .transform((value) => value.toLowerCase());

const optionalDecimal = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) =>
        value === '' ||
        (!Number.isNaN(Number(value)) && Number(value) >= min && Number(value) <= max),
      `${label} must be between ${min} and ${max}.`,
    )
    .transform((value) => (value === '' ? undefined : Number(value)))
    .optional();

const optionalInteger = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) =>
        value === '' || (/^\d+$/.test(value) && Number(value) >= min && Number(value) <= max),
      `${label} must be a whole number between ${min} and ${max}.`,
    )
    .transform((value) => (value === '' ? undefined : Number(value)))
    .optional();

export const labProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter the laboratory name.')
      .max(160, 'Use 160 characters or fewer.'),
    legalName: optionalTrimmed(200, 'Use 200 characters or fewer.'),
    description: optionalTrimmed(4000, 'Use 4000 characters or fewer.'),
    phone: requiredPhone,
    email: requiredEmail,
    website: optionalTrimmed(200, 'Use 200 characters or fewer.'),
    registrationNumber: optionalTrimmed(80, 'Use 80 characters or fewer.'),
    gstin: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .refine(
        (value) => value === '' || GSTIN_PATTERN.test(value),
        'A GSTIN is 15 characters, for example 23ABCDE1234F1Z5.',
      )
      .transform((value) => (value === '' ? undefined : value))
      .optional(),
    establishedYear: optionalInteger(1900, 2100, 'The establishment year'),
    nablAccredited: z.boolean(),
    homeCollectionAvailable: z.boolean(),
    homeCollectionFeeRupees: z
      .string()
      .trim()
      .refine(
        (value) => value === '' || (!Number.isNaN(Number(value)) && Number(value) >= 0),
        'The fee cannot be negative.',
      )
      .transform((value) => (value === '' ? 0 : Math.round(Number(value) * 100))),
    homeCollectionRadiusKm: optionalDecimal(0, 50, 'The collection radius'),
    dailyHomeCollectionCapacity: optionalInteger(1, 500, 'The daily capacity'),
  })
  .superRefine((values, ctx) => {
    if (values.homeCollectionAvailable && values.homeCollectionRadiusKm === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['homeCollectionRadiusKm'],
        message: 'Give the radius you will collect within.',
      });
    }

    if (values.homeCollectionAvailable && values.dailyHomeCollectionCapacity === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['dailyHomeCollectionCapacity'],
        message: 'Give the number of collections you can do per day.',
      });
    }
  });

export type LabProfileValues = z.output<typeof labProfileSchema>;
export type LabProfileInput = z.input<typeof labProfileSchema>;

export const labAddressSchema = z
  .object({
    label: optionalTrimmed(40, 'Use 40 characters or fewer.'),
    line1: z
      .string()
      .trim()
      .min(3, 'Enter the building and street.')
      .max(200, 'Use 200 characters or fewer.'),
    line2: optionalTrimmed(200, 'Use 200 characters or fewer.'),
    locality: z
      .string()
      .trim()
      .min(2, 'Enter the locality.')
      .max(120, 'Use 120 characters or fewer.'),
    city: z.string().trim().max(80, 'Use 80 characters or fewer.'),
    state: z.string().trim().max(80, 'Use 80 characters or fewer.'),
    pincode: z
      .string()
      .trim()
      .refine((value) => PINCODE_PATTERN.test(value), 'Enter a valid 6-digit PIN code.'),
    landmark: optionalTrimmed(160, 'Use 160 characters or fewer.'),
    latitude: optionalDecimal(-90, 90, 'Latitude'),
    longitude: optionalDecimal(-180, 180, 'Longitude'),
  })
  .superRefine((values, ctx) => {
    if ((values.latitude === undefined) !== (values.longitude === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [values.latitude === undefined ? 'latitude' : 'longitude'],
        message: 'Give both coordinates, or leave both blank.',
      });
    }
  });

export type LabAddressValues = z.output<typeof labAddressSchema>;
export type LabAddressInput = z.input<typeof labAddressSchema>;

const daySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isClosed: z.boolean(),
  opensAt: z.string(),
  closesAt: z.string(),
});

export type OperatingDay = z.input<typeof daySchema>;

export const operatingHoursSchema = z
  .array(daySchema)
  .length(7, 'Give a schedule for all seven days.')
  .superRefine((days, ctx) => {
    days.forEach((day, index) => {
      if (day.isClosed) return;

      if (!TIME_PATTERN.test(day.opensAt)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'opensAt'],
          message: 'Enter an opening time.',
        });
      }

      if (!TIME_PATTERN.test(day.closesAt)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'closesAt'],
          message: 'Enter a closing time.',
        });
      }

      if (
        TIME_PATTERN.test(day.opensAt) &&
        TIME_PATTERN.test(day.closesAt) &&
        day.opensAt >= day.closesAt
      ) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'closesAt'],
          message: 'Closing time must be after opening time.',
        });
      }
    });

    if (days.every((day) => day.isClosed)) {
      ctx.addIssue({
        code: 'custom',
        path: [0, 'isClosed'],
        message: 'Open on at least one day of the week.',
      });
    }
  });

export const reviewDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'changes_requested']),
  note: z
    .string()
    .trim()
    .min(20, 'Give a reason of at least 20 characters; the laboratory will read it.')
    .max(2000, 'Use 2000 characters or fewer.'),
});

export type ReviewDecisionValues = z.output<typeof reviewDecisionSchema>;

export const labStatusNoteSchema = z.object({
  note: z
    .string()
    .trim()
    .min(10, 'Give a reason of at least 10 characters.')
    .max(1000, 'Use 1000 characters or fewer.'),
});

export type LabStatusNoteValues = z.output<typeof labStatusNoteSchema>;

// -----------------------------------------------------------------------------
// Documents
// -----------------------------------------------------------------------------
export const DOCUMENT_TYPES: DocumentType[] = [
  'clinical_establishment_registration',
  'owner_id_proof',
  'gst_certificate',
  'nabl_certificate',
  'lab_license',
  'other',
];

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  clinical_establishment_registration: 'Clinical Establishment registration',
  owner_id_proof: 'Owner identity proof',
  gst_certificate: 'GST certificate',
  nabl_certificate: 'NABL certificate (optional)',
  lab_license: 'Laboratory licence',
  other: 'Other supporting document',
};

export const DOCUMENT_DESCRIPTIONS: Record<DocumentType, string> = {
  clinical_establishment_registration:
    'Certificate issued under the Clinical Establishments Act for this premises.',
  owner_id_proof: 'Aadhaar, passport, driving licence or PAN of the owner.',
  gst_certificate: 'Required because a GSTIN was provided for this laboratory.',
  nabl_certificate: 'Shown as an accreditation badge once approved, if supplied.',
  lab_license: 'Municipal or state laboratory licence, where applicable.',
  other: 'Anything else that supports the application.',
};

export const REQUIRED_DOCUMENT_TYPES: DocumentType[] = [
  'clinical_establishment_registration',
  'owner_id_proof',
];

export function requiredDocumentsFor(gstin: string | null | undefined): DocumentType[] {
  return gstin ? [...REQUIRED_DOCUMENT_TYPES, 'gst_certificate'] : [...REQUIRED_DOCUMENT_TYPES];
}

// -----------------------------------------------------------------------------
// Display
// -----------------------------------------------------------------------------
export const LAB_STATUS_LABELS: Record<LaboratoryStatus, string> = {
  draft: 'Draft',
  pending_verification: 'Pending verification',
  verified: 'Verified',
  rejected: 'Rejected',
  suspended: 'Suspended',
  archived: 'Archived',
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  changes_requested: 'Changes requested',
};

export const WEEKDAYS = [
  { value: 0, label: 'Sunday', short: 'Sun' },
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
] as const;

/** 45000 → "450.00" for an amount input. */
export function paiseToRupeeInput(paise: number): string {
  return (paise / 100).toFixed(2);
}
