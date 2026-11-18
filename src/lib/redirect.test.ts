import { describe, expect, it } from 'vitest';

import { safeRedirectPath } from './redirect';

describe('safeRedirectPath', () => {
  it('keeps a same-origin path with query and hash', () => {
    expect(safeRedirectPath('/lab/bookings?status=pending#top')).toBe(
      '/lab/bookings?status=pending#top',
    );
  });

  it('keeps the root path', () => {
    expect(safeRedirectPath('/')).toBe('/');
  });

  it.each([
    ['https://evil.example/account'],
    ['//evil.example/account'],
    ['/\\evil.example/account'],
    ['javascript:alert(1)'],
    ['account'],
    [''],
    [null],
    [42],
  ])('falls back for unsafe input %s', (candidate) => {
    expect(safeRedirectPath(candidate)).toBe('/account');
  });

  it('does not bounce back into an auth route', () => {
    expect(safeRedirectPath('/signin?next=/account')).toBe('/account');
    expect(safeRedirectPath('/signup')).toBe('/account');
    expect(safeRedirectPath('/reset-password/abc')).toBe('/account');
  });

  it('rejects absurdly long input', () => {
    expect(safeRedirectPath(`/${'a'.repeat(600)}`)).toBe('/account');
  });

  it('honours a custom fallback', () => {
    expect(safeRedirectPath('https://evil.example', '/')).toBe('/');
  });
});
