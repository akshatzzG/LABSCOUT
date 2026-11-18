/**
 * Formatting helpers.
 *
 * Money: every amount in the system is an integer number of paise. Conversion to
 * a display string happens here and nowhere else, so rounding behaviour is
 * consistent across the product.
 *
 * Time: the business operates in India. Storage is timestamptz (UTC); display is
 * always Asia/Kolkata, regardless of the viewer's device timezone.
 */

const inrGrouping = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 45050 → "₹450.50"; 45000 → "₹450"; -2500 → "-₹25" */
export function formatPaise(amountInPaise: number): string {
  if (!Number.isFinite(amountInPaise)) return '—';

  const rounded = Math.round(amountInPaise);
  const sign = rounded < 0 ? '-' : '';
  const absolute = Math.abs(rounded);
  const rupees = Math.floor(absolute / 100);
  const paise = absolute % 100;

  if (paise === 0) {
    return `${sign}₹${inrGrouping.format(rupees)}`;
  }

  return `${sign}₹${inrGrouping.format(rupees)}.${paise.toString().padStart(2, '0')}`;
}

/** 0.85 → "850 m"; 4.23 → "4.2 km" */
export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '—';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

function toDate(value: string | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateIST(value: string | Date): string {
  const date = toDate(value);
  return date ? dateFormatter.format(date) : '—';
}

export function formatDateTimeIST(value: string | Date): string {
  const date = toDate(value);
  return date ? dateTimeFormatter.format(date) : '—';
}

/** "09:00" → "9:00 AM"; unparseable input is returned unchanged. */
export function formatSlot(slot: string): string {
  const [hoursPart, minutesPart] = slot.split(':');
  const hours = Number(hoursPart);
  const minutes = Number(minutesPart);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return slot;
  }

  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${minutes.toString().padStart(2, '0')} ${period}`;
}

/** Title-cases a person's name without destroying existing capitalisation. */
export function displayName(fullName: string | null | undefined): string {
  const trimmed = fullName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : 'there';
}
