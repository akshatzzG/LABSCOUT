import { z } from 'zod';

/**
 * Shared booking validation (ADR-012).
 *
 * The same schema validates the form and shapes the `create_booking` payload.
 * Amounts are never part of that payload on purpose: the RPC recomputes every
 * price from `laboratory_tests` / `test_packages` inside a locked transaction.
 */

export const bookingItemSchema = z.object({
  itemType: z.enum(['test', 'package']),
  id: z.uuid(),
  name: z.string().trim().min(2),
  quantity: z.number().int().min(1).max(10),
});

export type BookingItemSelection = z.output<typeof bookingItemSchema>;

export const bookingFormSchema = z
  .object({
    labId: z.uuid(),
    items: z.array(bookingItemSchema).min(1, 'Choose at least one test or package.').max(50),
    collectionType: z.enum(['walk_in', 'home_collection']),
    scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
    scheduledSlot: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Choose a time.'),
    patientName: z.string().trim().min(2, 'Enter your full name.').max(120),
    patientPhone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{10,15}$/, 'Enter a valid 10–15 digit phone number.'),
    patientEmail: z
      .string()
      .trim()
      .max(200)
      .refine((value) => value === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value), {
        message: 'Enter a valid email address.',
      }),
    addressLine: z.string().trim().max(300),
    addressLocality: z.string().trim().max(120),
    addressCity: z.string().trim().max(120),
    addressPincode: z
      .string()
      .trim()
      .refine((value) => value === '' || /^[1-9][0-9]{5}$/.test(value), {
        message: 'Enter a valid 6-digit pincode.',
      }),
    addressLatitude: z.number().min(-90).max(90).nullable(),
    addressLongitude: z.number().min(-180).max(180).nullable(),
    notes: z.string().trim().max(1000, 'Use 1000 characters or fewer.'),
  })
  .superRefine((values, ctx) => {
    if (values.collectionType !== 'home_collection') return;

    if (!values.addressLine) {
      ctx.addIssue({ code: 'custom', path: ['addressLine'], message: 'Enter your address.' });
    }
    if (!values.addressLocality) {
      ctx.addIssue({ code: 'custom', path: ['addressLocality'], message: 'Enter your locality.' });
    }
    if (values.addressLatitude === null || values.addressLongitude === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['addressLatitude'],
        message: 'Use my location so the lab can check its collection radius.',
      });
    }
  });

export type BookingFormValues = z.input<typeof bookingFormSchema>;
export type ValidatedBookingForm = z.output<typeof bookingFormSchema>;

export type CreateBookingPayload = {
  laboratory_id: string;
  client_request_id: string;
  collection_type: 'walk_in' | 'home_collection';
  scheduled_date: string;
  scheduled_slot: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string | null;
  address_line: string | null;
  address_locality: string | null;
  address_city: string | null;
  address_pincode: string | null;
  address_latitude: number | null;
  address_longitude: number | null;
  notes: string | null;
  items: Array<{
    item_type: 'test' | 'package';
    diagnostic_test_id?: string;
    package_id?: string;
    quantity: number;
  }>;
};

/** Builds the RPC payload from validated form values. No price is included. */
export function toCreateBookingPayload(
  values: ValidatedBookingForm,
  clientRequestId: string,
): CreateBookingPayload {
  return {
    laboratory_id: values.labId,
    client_request_id: clientRequestId,
    collection_type: values.collectionType,
    scheduled_date: values.scheduledDate,
    scheduled_slot: values.scheduledSlot,
    patient_name: values.patientName,
    patient_phone: values.patientPhone,
    patient_email: values.patientEmail || null,
    address_line: values.collectionType === 'home_collection' ? values.addressLine : null,
    address_locality: values.collectionType === 'home_collection' ? values.addressLocality : null,
    address_city:
      values.collectionType === 'home_collection' ? values.addressCity || 'Indore' : null,
    address_pincode: values.collectionType === 'home_collection' ? values.addressPincode : null,
    address_latitude: values.collectionType === 'home_collection' ? values.addressLatitude : null,
    address_longitude: values.collectionType === 'home_collection' ? values.addressLongitude : null,
    notes: values.notes || null,
    items: values.items.map((item) =>
      item.itemType === 'test'
        ? { item_type: 'test', diagnostic_test_id: item.id, quantity: item.quantity }
        : { item_type: 'package', package_id: item.id, quantity: item.quantity },
    ),
  };
}

/** Stable per-attempt key. Reusing it after a timeout returns the same booking. */
export function newClientRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

/** YYYY-MM-DD in Asia/Kolkata, independent of the visitor's device timezone. */
export function kolkataDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/** Hourly slots that fit inside one lab-defined operating window. */
export function slotsForWindow(opensAt: string, closesAt: string): string[] {
  const toMinutes = (value: string) => {
    const [hoursPart, minutesPart] = value.split(':');
    const hours = Number(hoursPart ?? Number.NaN);
    const minutes = Number(minutesPart ?? Number.NaN);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return Number.NaN;
    return hours * 60 + minutes;
  };
  const open = toMinutes(opensAt);
  const close = toMinutes(closesAt);
  const slots: string[] = [];

  for (let minutes = Math.ceil(open / 60) * 60; minutes + 60 <= close; minutes += 60) {
    slots.push(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:00`);
  }
  return slots;
}
