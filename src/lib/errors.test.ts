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
    expect(
      toAppError({ message: 'MFA_REQUIRED: admin actions require a verified second factor' }),
    ).toMatchObject({
      code: 'MFA_REQUIRED',
      message: 'Admin actions require a verified second factor.',
    });
    expect(toAppError({ message: 'REAUTH_REQUIRED: sign in again' })).toMatchObject({
      code: 'REAUTH_REQUIRED',
      message: 'Please confirm your password again before deleting your account.',
    });
  });

  it('keeps the actionable detail of our own validation and conflict messages', () => {
    const validation = toAppError({
      message: 'VALIDATION_FAILED: the decision note must be at least 20 characters',
    });
    expect(validation.code).toBe('VALIDATION_FAILED');
    expect(validation.message).toBe('the decision note must be at least 20 characters');

    const conflict = toAppError({
      message: 'CONFLICT: a verification is already in progress',
    });
    expect(conflict.code).toBe('CONFLICT');
    expect(conflict.message).toBe('a verification is already in progress');
  });

  it('falls back to the default message when a validation token has no detail', () => {
    const error = toAppError({ message: 'VALIDATION_FAILED' });
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.message).toBe(
      'Some required information is missing. Check the highlighted items.',
    );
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

describe('GoTrue error translation', () => {
  it('maps credential failures without echoing the provider message', () => {
    const error = toAppError({ message: 'Invalid login credentials', status: 400 });

    expect(error.code).toBe('INVALID_CREDENTIALS');
    expect(error.message).toBe('Email or password is incorrect.');
  });

  it('distinguishes an unconfirmed address from a wrong password', () => {
    expect(toAppError({ message: 'Email not confirmed', status: 400 }).code).toBe(
      'EMAIL_UNVERIFIED',
    );
    expect(toAppError({ code: 'email_not_confirmed', message: '' }).code).toBe('EMAIL_UNVERIFIED');
  });

  it('maps expired links to a recoverable message', () => {
    expect(toAppError({ code: 'otp_expired', message: 'Token has expired' }).code).toBe(
      'LINK_EXPIRED',
    );
    expect(toAppError({ message: 'Email link is invalid or has expired' }).code).toBe(
      'LINK_EXPIRED',
    );
  });

  it('maps weak-password rejections to a field error', () => {
    expect(toAppError({ message: 'Password should be at least 10 characters.' }).code).toBe(
      'INVALID_INPUT',
    );
  });

  it('maps signup-disabled instances to FORBIDDEN', () => {
    expect(toAppError({ message: 'Signups not allowed for this instance' }).code).toBe('FORBIDDEN');
  });

  it('maps provider rate limits by code as well as status', () => {
    expect(toAppError({ code: 'over_email_send_rate_limit', message: '' }).code).toBe(
      'RATE_LIMITED',
    );
  });
});
