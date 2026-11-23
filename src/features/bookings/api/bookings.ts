import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type {
  Booking,
  BookingItem,
  BookingStatus,
  BookingStatusHistory,
  Json,
  Laboratory,
  LaboratoryAddress,
  LabOperatingHours,
  CreateBookingResult,
  TransitionBookingResult,
} from '@/shared/types/database';

import type { CreateBookingPayload } from '../schemas';

export type BookingWithLab = Booking & {
  laboratoryName: string;
  laboratorySlug: string | null;
};

export type BookingDetail = {
  booking: Booking;
  items: BookingItem[];
  timeline: BookingStatusHistory[];
  laboratoryName: string;
  laboratorySlug: string | null;
};

export type BookingLab = {
  laboratory: Laboratory;
  address: LaboratoryAddress | null;
  hours: LabOperatingHours[];
};

export type BookingSettings = {
  slaHours: number;
  cutoffHours: number;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected response';
}

async function labNames(ids: string[]): Promise<Map<string, { name: string; slug: string }>> {
  const result = new Map<string, { name: string; slug: string }>();
  if (ids.length === 0) return result;

  const { data, error } = await supabase
    .from('laboratories')
    .select('id, name, slug')
    .in('id', ids);

  if (error) throw toAppError(error);
  for (const row of data ?? []) result.set(row.id, { name: row.name, slug: row.slug });
  return result;
}

export async function fetchBookingSettings(): Promise<BookingSettings> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'booking')
    .maybeSingle();

  if (error) throw toAppError(error);

  const value = data?.value as { sla_hours?: unknown; cutoff_hours?: unknown } | undefined;
  const slaHours = Number(value?.sla_hours);
  const cutoffHours = Number(value?.cutoff_hours);

  return {
    slaHours: Number.isFinite(slaHours) && slaHours >= 0 ? slaHours : 24,
    cutoffHours: Number.isFinite(cutoffHours) && cutoffHours >= 0 ? cutoffHours : 4,
  };
}

export async function fetchBookingLab(labId: string): Promise<BookingLab> {
  const lab = await supabase.from('laboratories').select('*').eq('id', labId).maybeSingle();
  if (lab.error) throw toAppError(lab.error);
  if (!lab.data) throw new AppError('NOT_FOUND');

  const [address, hours] = await Promise.all([
    supabase
      .from('laboratory_addresses')
      .select('*')
      .eq('laboratory_id', labId)
      .eq('is_primary', true)
      .maybeSingle(),
    supabase.from('lab_operating_hours').select('*').eq('laboratory_id', labId),
  ]);

  if (address.error) throw toAppError(address.error);
  if (hours.error) throw toAppError(hours.error);

  return {
    laboratory: lab.data,
    address: address.data,
    hours: hours.data ?? [],
  };
}

export async function createBooking(payload: CreateBookingPayload): Promise<CreateBookingResult> {
  const { data, error } = await supabase.rpc('create_booking', { p_payload: payload as Json });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'create_booking returned no row');
  return data;
}

export async function transitionBooking(
  bookingId: string,
  next: BookingStatus,
  reason?: string,
): Promise<TransitionBookingResult> {
  const { data, error } = await supabase.rpc('transition_booking', {
    p_booking_id: bookingId,
    p_next: next,
    p_reason: reason ?? null,
  });
  if (error) throw toAppError(error);
  if (!data) throw new AppError('INTERNAL', undefined, 'transition_booking returned no row');
  return data;
}

export async function fetchMyBookings(): Promise<BookingWithLab[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw toAppError(error);
  const labs = await labNames((data ?? []).map((row) => row.laboratory_id));

  return (data ?? []).map((booking) => ({
    ...booking,
    laboratoryName: labs.get(booking.laboratory_id)?.name ?? 'Laboratory',
    laboratorySlug: labs.get(booking.laboratory_id)?.slug ?? null,
  }));
}

export async function fetchBookingDetail(bookingId: string): Promise<BookingDetail> {
  const [bookingRow, items, timeline] = await Promise.all([
    supabase.from('bookings').select('*').eq('id', bookingId).maybeSingle(),
    supabase.from('booking_items').select('*').eq('booking_id', bookingId).order('id'),
    supabase
      .from('booking_status_history')
      .select('*')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false }),
  ]);

  if (bookingRow.error) throw toAppError(bookingRow.error);
  if (!bookingRow.data) throw new AppError('NOT_FOUND');
  if (items.error) throw toAppError(items.error);
  if (timeline.error) throw toAppError(timeline.error);

  const labs = await labNames([bookingRow.data.laboratory_id]);
  const lab = labs.get(bookingRow.data.laboratory_id);

  return {
    booking: bookingRow.data,
    items: items.data ?? [],
    timeline: timeline.data ?? [],
    laboratoryName: lab?.name ?? 'Laboratory',
    laboratorySlug: lab?.slug ?? null,
  };
}

export async function fetchLabBookings(labId: string): Promise<BookingWithLab[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select('*')
    .eq('laboratory_id', labId)
    .order('scheduled_date', { ascending: true })
    .order('scheduled_slot', { ascending: true })
    .limit(200);

  if (error) throw toAppError(error);
  const labs = await labNames([labId]);

  return (data ?? []).map((booking) => ({
    ...booking,
    laboratoryName: labs.get(booking.laboratory_id)?.name ?? 'Laboratory',
    laboratorySlug: labs.get(booking.laboratory_id)?.slug ?? null,
  }));
}

/** Server truth is still enforced in the RPC; this only hides impossible CTAs. */
export function canPatientCancel(
  booking: Booking,
  settings: BookingSettings,
  now = new Date(),
): boolean {
  if (booking.status === 'pending') return true;
  if (booking.status !== 'confirmed') return false;

  const slotStart = new Date(`${booking.scheduled_date}T${booking.scheduled_slot}:00+05:30`);
  const cutoff = slotStart.getTime() - settings.cutoffHours * 60 * 60 * 1000;
  return now.getTime() < cutoff;
}

export function bookingErrorDetail(error: unknown): string | undefined {
  const normalized = toAppError(error);
  return normalized.code === 'INVALID_INPUT' || normalized.code === 'VALIDATION_FAILED'
    ? normalized.message
    : undefined;
}

export { errorMessage };
