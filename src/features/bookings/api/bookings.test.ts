import { describe, expect, it } from 'vitest';

import type { Booking, BookingStatus } from '@/shared/types/database';

import { canPatientCancel, type BookingSettings } from './bookings';

const SETTINGS: BookingSettings = { slaHours: 24, cutoffHours: 4 };

function booking(
  status: BookingStatus,
  scheduledDate = '2026-12-10',
  scheduledSlot = '09:00',
): Booking {
  return {
    id: 'booking-1',
    booking_number: 'LS-2026-000001',
    patient_id: 'patient-1',
    laboratory_id: 'lab-1',
    status,
    collection_type: 'walk_in',
    scheduled_date: scheduledDate,
    scheduled_slot: scheduledSlot,
    patient_name: 'Demo Patient',
    patient_phone: '+919876500030',
    patient_email: 'patient@labscout.test',
    address_line: null,
    address_locality: null,
    address_city: 'Indore',
    address_pincode: null,
    address_latitude: null,
    address_longitude: null,
    notes: null,
    subtotal_paise: 45050,
    discount_paise: 0,
    home_collection_fee_paise: 0,
    total_paise: 45050,
    payment_mode: 'pay_at_lab',
    payment_status: 'unpaid',
    client_request_id: 'request-1',
    cancellation_reason: null,
    cancelled_by: null,
    created_at: '2026-11-23T05:00:00.000Z',
    updated_at: '2026-11-23T05:00:00.000Z',
    confirmed_at: status === 'pending' ? null : '2026-11-23T05:30:00.000Z',
    completed_at: null,
    closed_at: null,
  };
}

describe('canPatientCancel', () => {
  it('allows cancelling a pending request at any time before expiry', () => {
    const now = new Date('2026-12-01T00:00:00.000Z');
    expect(canPatientCancel(booking('pending'), SETTINGS, now)).toBe(true);
  });

  it('allows cancelling a confirmed booking before the cutoff', () => {
    // 09:00 IST is 03:30 UTC; with a 4 hour cutoff the deadline is 23:30 UTC
    // on the previous day.
    const before = new Date('2026-12-09T23:29:00.000Z');
    expect(canPatientCancel(booking('confirmed'), SETTINGS, before)).toBe(true);
  });

  it('hides cancellation once the confirmed cutoff has passed', () => {
    const after = new Date('2026-12-09T23:31:00.000Z');
    expect(canPatientCancel(booking('confirmed'), SETTINGS, after)).toBe(false);
  });

  it('treats the cutoff boundary itself as too late', () => {
    const boundary = new Date('2026-12-09T23:30:00.000Z');
    expect(canPatientCancel(booking('confirmed'), SETTINGS, boundary)).toBe(false);
  });

  it('never allows cancellation from a terminal state', () => {
    const now = new Date('2026-12-01T00:00:00.000Z');
    for (const status of ['completed', 'rejected', 'cancelled', 'no_show', 'expired'] as const) {
      expect(canPatientCancel(booking(status), SETTINGS, now)).toBe(false);
    }
  });

  it('honours a custom cutoff from app settings', () => {
    // 00:30 UTC on the appointment day is past the 4h cutoff (23:30 UTC the
    // previous day) but before a 2h cutoff (01:30 UTC).
    const now = new Date('2026-12-10T00:30:00.000Z');
    expect(canPatientCancel(booking('confirmed'), SETTINGS, now)).toBe(false);
    expect(canPatientCancel(booking('confirmed'), { ...SETTINGS, cutoffHours: 2 }, now)).toBe(true);
  });
});
