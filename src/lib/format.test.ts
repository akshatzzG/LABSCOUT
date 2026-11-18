import { describe, expect, it } from 'vitest';

import {
  displayName,
  formatDateIST,
  formatDateTimeIST,
  formatDistance,
  formatPaise,
  formatSlot,
} from './format';

describe('formatPaise', () => {
  it('omits decimals for whole rupees', () => {
    expect(formatPaise(45000)).toBe('₹450');
    expect(formatPaise(0)).toBe('₹0');
  });

  it('keeps two decimals when paise are present', () => {
    expect(formatPaise(45050)).toBe('₹450.50');
    expect(formatPaise(45005)).toBe('₹450.05');
  });

  it('uses Indian digit grouping', () => {
    expect(formatPaise(12345678)).toBe('₹1,23,456.78');
  });

  it('handles negative amounts', () => {
    expect(formatPaise(-2500)).toBe('-₹25');
  });

  it('returns an em dash for non-finite input', () => {
    expect(formatPaise(Number.NaN)).toBe('—');
    expect(formatPaise(Number.POSITIVE_INFINITY)).toBe('—');
  });
});

describe('formatDistance', () => {
  it('uses metres below one kilometre', () => {
    expect(formatDistance(0.85)).toBe('850 m');
  });

  it('uses one decimal above one kilometre', () => {
    expect(formatDistance(4.23)).toBe('4.2 km');
  });

  it('rejects invalid values', () => {
    expect(formatDistance(-1)).toBe('—');
  });
});

describe('formatSlot', () => {
  it('formats 24h times as 12h', () => {
    expect(formatSlot('09:00')).toBe('9:00 AM');
    expect(formatSlot('13:45')).toBe('1:45 PM');
    expect(formatSlot('00:30')).toBe('12:30 AM');
    expect(formatSlot('12:00')).toBe('12:00 PM');
  });

  it('returns unparseable input unchanged', () => {
    expect(formatSlot('not-a-time')).toBe('not-a-time');
  });
});

describe('IST date formatting', () => {
  const timestamp = '2026-01-15T10:30:00.000Z';

  it('renders dates in Asia/Kolkata', () => {
    expect(formatDateIST(timestamp)).toMatch(/15 Jan 2026/);
  });

  it('renders date and time in Asia/Kolkata', () => {
    expect(formatDateTimeIST(timestamp)).toMatch(/15 Jan 2026/);
    expect(formatDateTimeIST(timestamp)).toMatch(/4:00 pm/i);
  });

  it('returns an em dash for invalid dates', () => {
    expect(formatDateIST('not-a-date')).toBe('—');
  });
});

describe('displayName', () => {
  it('falls back when the name is empty', () => {
    expect(displayName(null)).toBe('there');
    expect(displayName('   ')).toBe('there');
  });

  it('preserves the given name', () => {
    expect(displayName('  Priya Sharma ')).toBe('Priya Sharma');
  });
});
