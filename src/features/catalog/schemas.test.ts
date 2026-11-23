import { describe, expect, it } from 'vitest';

import {
  aliasesToArray,
  applyPriceCsv,
  offerDraftSchema,
  offerToPayload,
  packageFormSchema,
  parsePriceCsv,
  rupeesToPaise,
  type OfferDraft,
} from './schemas';

const TEST_ID = '11111111-1111-4111-8111-111111111111';

function draft(overrides: Partial<OfferDraft> = {}): OfferDraft {
  return {
    offerId: null,
    diagnosticTestId: TEST_ID,
    testName: 'Thyroid Profile',
    shortName: 'Thyroid',
    categoryName: 'Biochemistry',
    price: '450',
    mrp: '600',
    tat: '24',
    isAvailable: true,
    homeCollectionAvailable: true,
    preparationNotes: '',
    ...overrides,
  };
}

describe('rupeesToPaise', () => {
  it('converts whole rupees', () => {
    expect(rupeesToPaise('450')).toBe(45000);
  });

  it('converts one or two decimal places', () => {
    expect(rupeesToPaise('450.5')).toBe(45050);
    expect(rupeesToPaise('450.50')).toBe(45050);
  });

  it('rejects text, negatives and more than two decimals', () => {
    expect(rupeesToPaise('')).toBeNull();
    expect(rupeesToPaise('abc')).toBeNull();
    expect(rupeesToPaise('-10')).toBeNull();
    expect(rupeesToPaise('10.005')).toBeNull();
  });
});

describe('offerDraftSchema', () => {
  it('accepts a valid price row', () => {
    expect(offerDraftSchema.safeParse(draft()).success).toBe(true);
  });

  it('rejects a zero price', () => {
    const result = offerDraftSchema.safeParse(draft({ price: '0' }));
    expect(result.success).toBe(false);
  });

  it('rejects a list price below the selling price', () => {
    const result = offerDraftSchema.safeParse(draft({ price: '500', mrp: '450' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['mrp']);
    }
  });

  it('rejects a turnaround time outside one to 720 hours', () => {
    expect(offerDraftSchema.safeParse(draft({ tat: '0' })).success).toBe(false);
    expect(offerDraftSchema.safeParse(draft({ tat: '721' })).success).toBe(false);
    expect(offerDraftSchema.safeParse(draft({ tat: '' })).success).toBe(true);
  });

  it('rejects preparation notes over 1000 characters', () => {
    expect(offerDraftSchema.safeParse(draft({ preparationNotes: 'x'.repeat(1001) })).success).toBe(
      false,
    );
  });
});

describe('offerToPayload', () => {
  it('converts rupees, blank optionals and the boolean flags', () => {
    const parsed = offerDraftSchema.parse(
      draft({ price: '450.50', mrp: '', tat: '', preparationNotes: 'Fast overnight.' }),
    );

    expect(offerToPayload(parsed)).toEqual({
      diagnostic_test_id: TEST_ID,
      price_paise: 45050,
      list_price_paise: null,
      is_available: true,
      home_collection_available: true,
      report_tat_hours: null,
      preparation_notes: 'Fast overnight.',
    });
  });
});

describe('parsePriceCsv', () => {
  it('skips blank lines and comments and strips a rupee sign', () => {
    const lines = parsePriceCsv('Thyroid Profile, ₹450, 600, 24\n\n# comment\nCBC, 200');

    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      lineNumber: 1,
      name: 'Thyroid Profile',
      price: '450',
      mrp: '600',
      tat: '24',
    });
    expect(lines[1]).toMatchObject({ name: 'CBC', price: '200', mrp: '', tat: '' });
  });
});

describe('applyPriceCsv', () => {
  it('matches by full name or short name and keeps untouched rows', () => {
    const drafts = [
      draft(),
      draft({
        diagnosticTestId: '22222222-2222-4222-8222-222222222222',
        testName: 'CBC',
        shortName: 'CBC',
      }),
    ];
    const result = applyPriceCsv(drafts, parsePriceCsv('Thyroid, 500, 650, 12'));

    expect(result.applied).toEqual(['Thyroid Profile']);
    expect(result.unmatched).toEqual([]);
    expect(result.drafts[0]).toMatchObject({ price: '500', mrp: '650', tat: '12' });
    expect(result.drafts[1]).toMatchObject({ price: '450' });
  });

  it('reports unmatched names and unusable prices', () => {
    const result = applyPriceCsv(
      [draft()],
      parsePriceCsv('Unknown Test, 100\nThyroid Profile, not-a-price'),
    );

    expect(result.unmatched).toEqual(['1: Unknown Test']);
    expect(result.invalid).toEqual(['2: Thyroid Profile has no usable price']);
    expect(result.drafts[0]?.price).toBe('450');
  });
});

describe('packageFormSchema', () => {
  const base = {
    name: 'Basic Panel',
    description: '',
    price: '900',
    mrp: '1200',
    isActive: true,
    homeCollectionAvailable: true,
    testIds: [TEST_ID],
  };

  it('accepts a valid package', () => {
    expect(packageFormSchema.safeParse(base).success).toBe(true);
  });

  it('requires at least one test', () => {
    expect(packageFormSchema.safeParse({ ...base, testIds: [] }).success).toBe(false);
  });

  it('rejects a package list price below its price', () => {
    expect(packageFormSchema.safeParse({ ...base, mrp: '800' }).success).toBe(false);
  });

  it('rejects a zero package price', () => {
    expect(packageFormSchema.safeParse({ ...base, price: '0' }).success).toBe(false);
  });
});

describe('aliasesToArray', () => {
  it('trims, lowercases and drops empty aliases', () => {
    expect(aliasesToArray(' TSH, T3 T4 , ,Thyroid')).toEqual(['tsh', 't3 t4', 'thyroid']);
  });
});
