import { z } from 'zod';

/**
 * Catalog and price-book validation.
 *
 * Money is entered in rupees and stored in paise. Every conversion happens
 * through `rupeesToPaise`, so the UI cannot send a float or a negative amount
 * that the database would have to guess about.
 */

const PAISE_PER_RUPEE = 100;

/** "450", "450.5", "450.50" → paise; anything else → null. */
export function rupeesToPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed) * PAISE_PER_RUPEE);
}

/** 45000 → "450.00" for an amount input. */
export function paiseToRupeeInput(paise: number): string {
  return (paise / 100).toFixed(2);
}

const priceField = z
  .string()
  .trim()
  .min(1, 'Enter a price.')
  .superRefine((value, ctx) => {
    const paise = rupeesToPaise(value);
    if (paise === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'Use rupees and paise, for example 450 or 450.50.',
      });
      return;
    }
    if (paise < 1) {
      ctx.addIssue({ code: 'custom', message: 'The price must be greater than zero.' });
    }
    if (paise > 10_000_000) {
      ctx.addIssue({ code: 'custom', message: 'The price cannot exceed ₹1,00,000.' });
    }
  });

const optionalListPriceField = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    if (value === '') return;
    const paise = rupeesToPaise(value);
    if (paise === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'Use rupees and paise, for example 500 or 500.50.',
      });
    }
  });

const optionalTatField = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 720),
    'The turnaround time must be a whole number between 1 and 720 hours.',
  );

export const offerDraftSchema = z
  .object({
    offerId: z.uuid().nullable(),
    diagnosticTestId: z.uuid(),
    testName: z.string().trim().min(1),
    shortName: z.string().nullable(),
    categoryName: z.string().trim().min(1),
    price: priceField,
    mrp: optionalListPriceField,
    tat: optionalTatField,
    isAvailable: z.boolean(),
    homeCollectionAvailable: z.boolean(),
    preparationNotes: z.string().trim().max(1000, 'Use 1000 characters or fewer.'),
  })
  .superRefine((values, ctx) => {
    const price = rupeesToPaise(values.price);
    const list = values.mrp === '' ? null : rupeesToPaise(values.mrp);

    if (price !== null && list !== null && list < price) {
      ctx.addIssue({
        code: 'custom',
        path: ['mrp'],
        message: 'The list price cannot be lower than the selling price.',
      });
    }
  });

export type OfferDraft = z.input<typeof offerDraftSchema>;
export type OfferDraftValues = z.output<typeof offerDraftSchema>;

export type LabTestPayload = {
  diagnostic_test_id: string;
  price_paise: number;
  list_price_paise: number | null;
  is_available: boolean;
  home_collection_available: boolean;
  report_tat_hours: number | null;
  preparation_notes: string | null;
};

export function offerToPayload(draft: OfferDraftValues): LabTestPayload {
  return {
    diagnostic_test_id: draft.diagnosticTestId,
    price_paise: rupeesToPaise(draft.price)!,
    list_price_paise: draft.mrp === '' ? null : rupeesToPaise(draft.mrp),
    is_available: draft.isAvailable,
    home_collection_available: draft.homeCollectionAvailable,
    report_tat_hours: draft.tat === '' ? null : Number(draft.tat),
    preparation_notes: draft.preparationNotes === '' ? null : draft.preparationNotes,
  };
}

export const packageFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter a package name.')
      .max(160, 'Use 160 characters or fewer.'),
    description: z.string().trim().max(2000, 'Use 2000 characters or fewer.'),
    price: priceField,
    mrp: optionalListPriceField,
    isActive: z.boolean(),
    homeCollectionAvailable: z.boolean(),
    testIds: z.array(z.uuid()).min(1, 'Choose at least one test.'),
  })
  .superRefine((values, ctx) => {
    const price = rupeesToPaise(values.price);
    const list = values.mrp === '' ? null : rupeesToPaise(values.mrp);

    if (price !== null && list !== null && list < price) {
      ctx.addIssue({
        code: 'custom',
        path: ['mrp'],
        message: 'The list price cannot be lower than the package price.',
      });
    }
  });

export type PackageFormValues = z.output<typeof packageFormSchema>;
export type PackageFormInput = z.input<typeof packageFormSchema>;

// -----------------------------------------------------------------------------
// Admin canonical catalog
// -----------------------------------------------------------------------------
export const categoryFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter a category name.').max(100, 'Use 100 characters or fewer.'),
  description: z.string().trim().max(2000, 'Use 2000 characters or fewer.'),
  sortOrder: z
    .string()
    .trim()
    .refine(
      (value) => /^\d+$/.test(value) && Number(value) >= 0 && Number(value) <= 1000,
      'Use a whole number between 0 and 1000.',
    ),
  isActive: z.boolean(),
});

export type CategoryFormValues = z.output<typeof categoryFormSchema>;

export const canonicalTestFormSchema = z
  .object({
    categoryId: z.uuid('Choose a category.'),
    name: z.string().trim().min(2, 'Enter the test name.').max(200, 'Use 200 characters or fewer.'),
    shortName: z.string().trim().max(80, 'Use 80 characters or fewer.'),
    aliases: z.string().trim().max(400, 'Use 400 characters or fewer.'),
    description: z.string().trim().max(4000, 'Use 4000 characters or fewer.'),
    sampleType: z.string().trim().max(40, 'Use 40 characters or fewer.'),
    container: z.string().trim().max(60, 'Use 60 characters or fewer.'),
    fastingRequired: z.boolean(),
    fastingHours: z.string().trim(),
    reportTatHours: optionalTatField,
    isActive: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!values.fastingRequired) return;

    if (
      !/^\d+$/.test(values.fastingHours) ||
      Number(values.fastingHours) < 0 ||
      Number(values.fastingHours) > 24
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['fastingHours'],
        message: 'Give the fasting window in whole hours, 0 to 24.',
      });
    }
  });

export type CanonicalTestFormValues = z.output<typeof canonicalTestFormSchema>;

export function aliasesToArray(value: string): string[] {
  return value
    .split(',')
    .map((alias) => alias.trim().toLowerCase())
    .filter(Boolean);
}

// -----------------------------------------------------------------------------
// CSV-like price paste
// -----------------------------------------------------------------------------
export type ParsedPriceLine = {
  lineNumber: number;
  name: string;
  price: string;
  mrp: string;
  tat: string;
};

export type CsvApplyResult = {
  drafts: OfferDraft[];
  applied: string[];
  unmatched: string[];
  invalid: string[];
};

/**
 * Parses one row per line: `Test name, price, mrp, tat`.
 *
 * `mrp` and `tat` are optional. A line with a name that is not in the current
 * price book is reported rather than silently ignored, so an owner can see why
 * a pasted row did not take effect.
 */
export function parsePriceCsv(text: string): ParsedPriceLine[] {
  return text
    .split(/\r?\n/)
    .map((line, index) => ({ line, lineNumber: index + 1 }))
    .filter(({ line }) => line.trim() !== '' && !line.trim().startsWith('#'))
    .map(({ line, lineNumber }) => {
      const parts = line.split(',').map((part) => part.trim().replace(/^₹\s*/, ''));
      return {
        lineNumber,
        name: parts[0] ?? '',
        price: parts[1] ?? '',
        mrp: parts[2] ?? '',
        tat: parts[3] ?? '',
      };
    });
}

export function applyPriceCsv(drafts: OfferDraft[], lines: ParsedPriceLine[]): CsvApplyResult {
  const next = drafts.map((draft) => ({ ...draft }));
  const applied: string[] = [];
  const unmatched: string[] = [];
  const invalid: string[] = [];

  for (const line of lines) {
    const match = next.find(
      (draft) =>
        draft.testName.toLowerCase() === line.name.toLowerCase() ||
        (draft.shortName ?? '').toLowerCase() === line.name.toLowerCase(),
    );

    if (!match) {
      unmatched.push(`${line.lineNumber}: ${line.name}`);
      continue;
    }

    if (rupeesToPaise(line.price) === null) {
      invalid.push(`${line.lineNumber}: ${line.name} has no usable price`);
      continue;
    }

    match.price = line.price;
    match.mrp = line.mrp;
    match.tat = line.tat;
    applied.push(match.testName);
  }

  return { drafts: next, applied, unmatched, invalid };
}

// -----------------------------------------------------------------------------
// Display
// -----------------------------------------------------------------------------
export const SAMPLE_TYPES = ['Blood', 'Urine', 'Stool', 'Swab', 'Serum', 'Plasma', 'Other'];

export function packageSavingPaise(itemisedPaise: number, packagePaise: number): number {
  return itemisedPaise - packagePaise;
}
