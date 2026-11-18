/**
 * Return-to-intent helper.
 *
 * After a guard redirects to `/signin?next=…`, the value in that parameter is
 * attacker-controlled. Anything that resolves off-origin is discarded: a login
 * form must never become an open redirect.
 */

const INTERNAL_ORIGIN = 'https://labscout.invalid';

// Signing back in should never land on another auth screen.
const AUTH_ROUTE_PREFIXES = [
  '/signin',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
] as const;

const MAX_LENGTH = 512;

export function safeRedirectPath(candidate: unknown, fallback = '/account'): string {
  if (typeof candidate !== 'string') return fallback;

  const trimmed = candidate.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_LENGTH) return fallback;
  if (!trimmed.startsWith('/')) return fallback;

  let url: URL;
  try {
    url = new URL(trimmed, INTERNAL_ORIGIN);
  } catch {
    return fallback;
  }

  // `//evil.example` and `/\evil.example` resolve to another origin.
  if (url.origin !== INTERNAL_ORIGIN) return fallback;

  if (
    AUTH_ROUTE_PREFIXES.some(
      (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
