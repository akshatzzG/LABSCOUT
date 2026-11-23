const PAISE_PER_RUPEE = 100;

/**
 * "450", "450.5", "450.50" → paise; anything else → null.
 *
 * Every user-entered amount passes through here before it reaches an RPC, so
 * the client never sends a float or a negative value that the database would
 * have to guess about.
 */
export function rupeesToPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed) * PAISE_PER_RUPEE);
}

/** 45000 → "450.00" for an amount input. */
export function paiseToRupeeInput(paise: number): string {
  return (paise / 100).toFixed(2);
}
