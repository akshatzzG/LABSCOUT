import { z } from 'zod';

/**
 * Validation shared by the client forms. The database and GoTrue remain the
 * final authority — these rules exist to give people a usable error before a
 * round trip, and to keep the policy in one readable place.
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Version of the privacy notice a signup accepts. Bump when the notice changes. */
export const CONSENT_VERSION = '2026-01';

/**
 * A short blocklist of passwords that satisfy length but are guessed first.
 * This is not a strength estimator: GoTrue is configured with a 10-character
 * minimum, and a real zxcvbn pass is a hardening task (M8), not a claim we make.
 */
const COMMON_PASSWORDS = new Set([
  'password123',
  'password1234',
  'qwertyuiop',
  'qwerty12345',
  '12345678910',
  'letmein123',
  'iloveyou123',
  'welcome1234',
  'admin12345',
  'labscout123',
  'abcd123456',
  'passw0rd123',
]);

export function isCommonPassword(password: string): boolean {
  const normalized = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  return COMMON_PASSWORDS.has(normalized);
}

export type PasswordCheck = { id: string; label: string; met: boolean };

export function passwordChecks(password: string): PasswordCheck[] {
  return [
    {
      id: 'length',
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    { id: 'letter', label: 'Contains a letter', met: /[a-z]/i.test(password) },
    { id: 'number', label: 'Contains a number', met: /\d/.test(password) },
    {
      id: 'variety',
      label: 'At least 5 different characters',
      met: new Set(password).size >= 5,
    },
    {
      id: 'common',
      label: 'Not a commonly used password',
      met: password.length > 0 && !isCommonPassword(password),
    },
  ];
}

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .max(254, 'Use 254 characters or fewer.')
  .pipe(z.email('Enter a valid email address.'))
  .transform((value) => value.toLowerCase());

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(16, 'Use at most 16 characters.')
  .transform((value) => (value === '' ? undefined : value))
  .optional()
  .refine(
    (value) => value === undefined || /^\+?[0-9]{10,15}$/.test(value),
    'Enter a 10-digit mobile number, optionally prefixed with +91.',
  );

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Use ${PASSWORD_MAX_LENGTH} characters or fewer.`)
  .refine((value) => /[a-z]/i.test(value), 'Include at least one letter.')
  .refine((value) => /\d/.test(value), 'Include at least one number.')
  .refine((value) => new Set(value).size >= 5, 'Use at least 5 different characters.')
  .refine((value) => !isCommonPassword(value), 'This password is too common. Choose another.');

export const accountTypeSchema = z.enum(['patient', 'lab_owner']);

export type AccountType = z.infer<typeof accountTypeSchema>;

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Enter your full name.')
      .max(120, 'Use 120 characters or fewer.'),
    email: emailSchema,
    phone: optionalPhoneSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Re-enter your password.'),
    accountType: accountTypeSchema,
    consent: z.boolean().refine((value) => value, 'You must accept the Privacy Notice.'),
  })
  .superRefine((values, ctx) => {
    if (values.password !== values.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }

    const localPart = values.email.split('@')[0] ?? '';
    if (localPart.length >= 4 && values.password.toLowerCase().includes(localPart.toLowerCase())) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'Do not use your email address in your password.',
      });
    }
  });

export type SignUpValues = z.output<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
});

export type SignInValues = z.output<typeof signInSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export type ForgotPasswordValues = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Re-enter your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export type ResetPasswordValues = z.output<typeof resetPasswordSchema>;

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Enter your full name.')
    .max(120, 'Use 120 characters or fewer.'),
  phone: optionalPhoneSchema,
  city: z
    .string()
    .trim()
    .max(80, 'Use 80 characters or fewer.')
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
});

export type ProfileValues = z.output<typeof profileSchema>;

export const deleteAccountSchema = z.object({
  confirmation: z
    .string()
    .trim()
    .refine((value) => value.toUpperCase() === 'DELETE', 'Type DELETE to confirm.'),
  // Proves password knowledge by signing in again before the RPC. The database
  // enforces the fresh session; this field only exists to start that flow.
  password: z.string().min(1, 'Enter your current password.'),
});

export type DeleteAccountValues = z.output<typeof deleteAccountSchema>;
