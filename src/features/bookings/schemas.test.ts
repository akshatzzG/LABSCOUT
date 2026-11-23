import { describe, expect, it } from 'vitest';

import {
  addDays,
  bookingFormSchema,
  kolkataDate,
  slotsForWindow,
  toCreateBookingPayload,
  type BookingFormValues,
} from './schemas';

const base: BookingFormValues = {
  labId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  items: [
    {
      itemType: 'test',
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      name: 'Complete Blood Count (CBC)',
      quantity: 1,
    },
  ],
  collectionType: 'walk_in',
  scheduledDate: '2026-11-25',
  scheduledSlot: '09:00',
  patientName: 'Ravi Patient',
  patientPhone: '+919876500123',
  patientEmail: '',
  addressLine: '',
  addressLocality: '',
  addressCity: '',
  addressPincode: '',
  addressLatitude: null,
  addressLongitude: null,
  notes: '',
};

describe('booking form schema', () => {
  it('accepts a walk-in booking', () => {
    expect(bookingFormSchema.safeParse(base).success).toBe(true);
  });

  it('requires a located address for home collection', () => {
    const result = bookingFormSchema.safeParse({
      ...base,
      collectionType: 'home_collection',
      addressPincode: '452001',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain('addressLine');
      expect(paths).toContain('addressLocality');
      expect(paths).toContain('addressLatitude');
    }
  });

  it('never includes a client price in the RPC payload', () => {
    const parsed = bookingFormSchema.parse(base);
    const payload = toCreateBookingPayload(parsed, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

    expect(payload).not.toHaveProperty('total_paise');
    expect(payload.items[0]).toEqual({
      item_type: 'test',
      diagnostic_test_id: base.items[0]!.id,
      quantity: 1,
    });
  });

  it('derives hourly slots from an operating window', () => {
    expect(slotsForWindow('07:30', '11:00')).toEqual(['08:00', '09:00', '10:00']);
    expect(slotsForWindow('09:00', '11:00')).toEqual(['09:00', '10:00']);
    // A slot is an hour long, so it must fit entirely inside the window.
    expect(slotsForWindow('09:15', '10:15')).toEqual([]);
    expect(slotsForWindow('09:15', '10:00')).toEqual([]);
  });

  it('formats dates in Asia/Kolkata and adds days without timezone drift', () => {
    // 18:30 UTC is already the next day in India.
    expect(kolkataDate(new Date('2026-11-23T18:30:00Z'))).toBe('2026-11-24');
    expect(addDays('2026-11-24', 30)).toBe('2026-12-24');
  });
});
