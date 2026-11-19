import { describe, expect, it } from 'vitest';

import {
  labAddressSchema,
  labProfileSchema,
  labStatusNoteSchema,
  operatingHoursSchema,
  requiredDocumentsFor,
  reviewDecisionSchema,
  type OperatingDay,
} from './schemas';

const validProfile = {
  name: 'Sunrise Diagnostics',
  legalName: '',
  description: '',
  phone: '+919876500001',
  email: 'Lab@Sunrise.example',
  website: '',
  registrationNumber: '',
  gstin: '',
  establishedYear: '2014',
  nablAccredited: false,
  homeCollectionAvailable: false,
  homeCollectionFeeRupees: '',
  homeCollectionRadiusKm: '',
  dailyHomeCollectionCapacity: '',
};

describe('labProfileSchema', () => {
  it('accepts a minimal profile and normalises the email', () => {
    const parsed = labProfileSchema.safeParse(validProfile);

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('lab@sunrise.example');
      expect(parsed.data.homeCollectionFeeRupees).toBe(0);
      expect(parsed.data.gstin).toBeUndefined();
    }
  });

  it('uppercases a GSTIN and rejects a malformed one', () => {
    const parsed = labProfileSchema.safeParse({ ...validProfile, gstin: '23abcde1234f1z5' });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.gstin).toBe('23ABCDE1234F1Z5');

    const bad = labProfileSchema.safeParse({ ...validProfile, gstin: '23ABC' });
    expect(bad.success).toBe(false);
  });

  it('requires a radius and capacity when home collection is offered', () => {
    const parsed = labProfileSchema.safeParse({
      ...validProfile,
      homeCollectionAvailable: true,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const fields = parsed.error.issues.map((issue) => issue.path[0]);
      expect(fields).toContain('homeCollectionRadiusKm');
      expect(fields).toContain('dailyHomeCollectionCapacity');
    }
  });

  it('converts the rupee fee input to integer paise', () => {
    const parsed = labProfileSchema.safeParse({
      ...validProfile,
      homeCollectionFeeRupees: '150.50',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.homeCollectionFeeRupees).toBe(15050);
  });
});

describe('requiredDocumentsFor', () => {
  it('always requires registration and owner identity', () => {
    expect(requiredDocumentsFor(null)).toEqual([
      'clinical_establishment_registration',
      'owner_id_proof',
    ]);
  });

  it('adds the GST certificate only when a GSTIN was supplied', () => {
    expect(requiredDocumentsFor('23ABCDE1234F1Z5')).toEqual([
      'clinical_establishment_registration',
      'owner_id_proof',
      'gst_certificate',
    ]);
  });
});

describe('labAddressSchema', () => {
  const validAddress = {
    label: 'Main',
    line1: '12 Scheme 54',
    line2: '',
    locality: 'Vijay Nagar',
    city: 'Indore',
    state: 'Madhya Pradesh',
    pincode: '452010',
    landmark: '',
    latitude: '',
    longitude: '',
  };

  it('accepts an address without coordinates', () => {
    expect(labAddressSchema.safeParse(validAddress).success).toBe(true);
  });

  it('rejects a PIN code that cannot exist', () => {
    expect(labAddressSchema.safeParse({ ...validAddress, pincode: '012345' }).success).toBe(false);
    expect(labAddressSchema.safeParse({ ...validAddress, pincode: '45201' }).success).toBe(false);
  });

  it('requires latitude and longitude together', () => {
    const parsed = labAddressSchema.safeParse({ ...validAddress, latitude: '22.75' });
    expect(parsed.success).toBe(false);
  });
});

function week(overrides: Partial<OperatingDay> = {}): OperatingDay[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isClosed: false,
    opensAt: '08:00',
    closesAt: '20:00',
    ...overrides,
  }));
}

describe('operatingHoursSchema', () => {
  it('accepts a full week', () => {
    expect(operatingHoursSchema.safeParse(week()).success).toBe(true);
  });

  it('rejects a closing time before the opening time', () => {
    const days = week();
    days[2] = { ...days[2]!, closesAt: '07:00' };
    expect(operatingHoursSchema.safeParse(days).success).toBe(false);
  });

  it('rejects a week with every day closed', () => {
    expect(operatingHoursSchema.safeParse(week({ isClosed: true })).success).toBe(false);
  });

  it('rejects an incomplete week', () => {
    expect(operatingHoursSchema.safeParse(week().slice(0, 6)).success).toBe(false);
  });
});

describe('reviewDecisionSchema', () => {
  it('requires a substantive note', () => {
    expect(
      reviewDecisionSchema.safeParse({ decision: 'approved', note: 'Looks fine' }).success,
    ).toBe(false);
    expect(
      reviewDecisionSchema.safeParse({
        decision: 'approved',
        note: 'Certificate and owner identity are legible and consistent.',
      }).success,
    ).toBe(true);
  });

  it('only accepts the three review outcomes', () => {
    expect(
      reviewDecisionSchema.safeParse({ decision: 'submitted', note: 'x'.repeat(30) }).success,
    ).toBe(false);
  });
});

describe('labStatusNoteSchema', () => {
  it('requires a reason of at least ten characters', () => {
    expect(labStatusNoteSchema.safeParse({ note: 'too short' }).success).toBe(false);
    expect(labStatusNoteSchema.safeParse({ note: 'Complaint upheld.' }).success).toBe(true);
  });
});
