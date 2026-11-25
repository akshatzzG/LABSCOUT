import { describe, expect, it } from 'vitest';

import {
  CONSENT_VERSION,
  PASSWORD_MIN_LENGTH,
  deleteAccountSchema,
  forgotPasswordSchema,
  isCommonPassword,
  passwordChecks,
  passwordSchema,
  profileSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from './schemas';

const validSignUp = {
  fullName: 'Anita Rao',
  email: 'Anita@Example.com',
  phone: '9876543210',
  password: 'corvid-harbour-42',
  confirmPassword: 'corvid-harbour-42',
  accountType: 'patient' as const,
  consent: true,
};

describe('consent', () => {
  it('pins a version that is recorded with the signup', () => {
    expect(CONSENT_VERSION).toMatch(/^\d{4}-\d{2}$/);
  });
});

describe('password policy', () => {
  it('rejects anything shorter than the configured minimum', () => {
    expect(passwordSchema.safeParse('a1b2c3d4').success).toBe(false);
    expect(passwordSchema.safeParse('a1b2c3d4e5').success).toBe(true);
    expect(PASSWORD_MIN_LENGTH).toBe(10);
  });

  it('requires a letter, a number and some variety', () => {
    expect(passwordSchema.safeParse('abcdefghij').success).toBe(false);
    expect(passwordSchema.safeParse('1234567890').success).toBe(false);
    expect(passwordSchema.safeParse('aaaaaaaaa1').success).toBe(false);
    expect(passwordSchema.safeParse('aaaaaaaa12').success).toBe(false);
    expect(passwordSchema.safeParse('abcdefghi1').success).toBe(true);
  });

  it('blocks common passwords even when padded with punctuation', () => {
    expect(isCommonPassword('Password123!')).toBe(true);
    expect(passwordSchema.safeParse('Password123!').success).toBe(false);
  });

  it('reports each rule to the strength meter', () => {
    const checks = passwordChecks('corvid-harbour-42');
    expect(checks).toHaveLength(5);
    expect(checks.every((check) => check.met)).toBe(true);
  });

  it('marks unmet rules as such', () => {
    const checks = passwordChecks('short');
    expect(checks.find((check) => check.id === 'length')?.met).toBe(false);
    expect(checks.find((check) => check.id === 'number')?.met).toBe(false);
  });
});

describe('signUpSchema', () => {
  it('normalises the email and drops an empty phone', () => {
    const parsed = signUpSchema.parse({ ...validSignUp, email: 'Anita@Example.com', phone: '' });

    expect(parsed.email).toBe('anita@example.com');
    expect(parsed.phone).toBeUndefined();
  });

  it('requires consent', () => {
    const result = signUpSchema.safeParse({ ...validSignUp, consent: false });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toContain('consent');
    }
  });

  it('rejects mismatched passwords', () => {
    const result = signUpSchema.safeParse({ ...validSignUp, confirmPassword: 'corvid-harbour-43' });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['confirmPassword']);
      expect(result.error.issues[0]?.message).toBe('Passwords do not match.');
    }
  });

  it('rejects a password containing the email local part', () => {
    const result = signUpSchema.safeParse({
      ...validSignUp,
      email: 'anita@example.com',
      password: 'anita-harbour-42',
      confirmPassword: 'anita-harbour-42',
    });

    expect(result.success).toBe(false);
  });

  it('rejects an invalid phone number', () => {
    const result = signUpSchema.safeParse({ ...validSignUp, phone: '12345' });
    expect(result.success).toBe(false);
  });
});

describe('other schemas', () => {
  it('sign-in only requires a non-empty password', () => {
    expect(signInSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(signInSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
  });

  it('forgot-password validates the email', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'a@b.co' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'a@b' }).success).toBe(false);
  });

  it('reset-password requires matching passwords', () => {
    expect(
      resetPasswordSchema.safeParse({
        password: 'corvid-harbour-42',
        confirmPassword: 'corvid-harbour-42',
      }).success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        password: 'corvid-harbour-42',
        confirmPassword: 'corvid-harbour-41',
      }).success,
    ).toBe(false);
  });

  it('profile allows an empty optional city', () => {
    const parsed = profileSchema.parse({ fullName: 'Anita Rao', phone: '', city: '' });

    expect(parsed.phone).toBeUndefined();
    expect(parsed.city).toBeUndefined();
  });

  it('account deletion requires the typed confirmation and a password', () => {
    expect(
      deleteAccountSchema.safeParse({ confirmation: 'delete', password: 'secret' }).success,
    ).toBe(true);
    expect(deleteAccountSchema.safeParse({ confirmation: 'yes', password: 'secret' }).success).toBe(
      false,
    );
    expect(deleteAccountSchema.safeParse({ confirmation: 'delete', password: '' }).success).toBe(
      false,
    );
  });
});
