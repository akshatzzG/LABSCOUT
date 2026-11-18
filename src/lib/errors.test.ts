import { describe, expect, it } from 'vitest';

import { AppError, isRetryable, toAppError } from './errors';

describe('toAppError', () => {
  it('returns an existing AppError unchanged', () => {
    const original = new AppError('CONFLICT');
    expect(toAppError(original)).toBe(original);
  });

  it('maps a missing Postgres privilege to FORBIDDEN without leaking the raw message', () => {
    const error = toAppError({
      code: '42501',
      message: 'permission denied for table profiles',
    });

    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).not.toContain('permission denied');
    expect(error.details).toEqual({
      code: '42501',
      message: 'permission denied for table profiles',
    });
  });

  it('maps RPC tokens raised by RAISE EXCEPTION', () => {
    expect(toAppError({ message: 'RATE_LIMITED: too many bookings' }).code).toBe('RATE_LIMITED');
    expect(toAppError({ message: 'EMAIL_UNVERIFIED' }).code).toBe('EMAIL_UNVERIFIED');
    expect(toAppError({ message: 'CONFLICT: already confirmed' }).code).toBe('CONFLICT');
  });

  it('maps a missing auth session', () => {
    expect(toAppError({ name: 'AuthSessionMissingError', message: 'no session' }).code).toBe(
      'AUTH_REQUIRED',
    );
  });

  it('maps HTTP status codes', () => {
    expect(toAppError({ status: 401 }).code).toBe('AUTH_REQUIRED');
    expect(toAppError({ status: 403 }).code).toBe('FORBIDDEN');
    expect(toAppError({ status: 429 }).code).toBe('RATE_LIMITED');
  });

  it('collapses unknown failures to INTERNAL with a safe message', () => {
    const error = toAppError(new Error('socket hung up at 10.0.0.4'));

    expect(error.code).toBe('INTERNAL');
    expect(error.message).not.toContain('10.0.0.4');
  });

  it('handles non-object throws', () => {
    expect(toAppError('boom').code).toBe('INTERNAL');
    expect(toAppError(null).code).toBe('INTERNAL');
  });
});

describe('isRetryable', () => {
  it('retries only internal failures', () => {
    expect(isRetryable(new AppError('INTERNAL'))).toBe(true);
    expect(isRetryable(new AppError('FORBIDDEN'))).toBe(false);
    expect(isRetryable(new AppError('INVALID_INPUT'))).toBe(false);
    expect(isRetryable(new AppError('RATE_LIMITED'))).toBe(false);
  });
});
