/**
 * Typed application errors.
 *
 * Rules:
 *  - The `message` on an `AppError` is safe to show a user.
 *  - Raw Postgres / PostgREST / network detail is kept in `details` for logging only.
 *  - Postgres RPCs raise stable tokens (`CONFLICT`, `RATE_LIMITED`, …) that we map here,
 *    so the UI never has to parse database prose.
 */

export type AppErrorCode =
  | 'AUTH_REQUIRED'
  | 'EMAIL_UNVERIFIED'
  | 'INVALID_CREDENTIALS'
  | 'LINK_EXPIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'MFA_REQUIRED'
  | 'REAUTH_REQUIRED'
  | 'INTERNAL';

const DEFAULT_MESSAGES: Record<AppErrorCode, string> = {
  AUTH_REQUIRED: 'Please sign in to continue.',
  EMAIL_UNVERIFIED: 'Please verify your email address to continue.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  LINK_EXPIRED: 'This link is invalid or has expired. Request a new one.',
  FORBIDDEN: 'You do not have permission to do that.',
  NOT_FOUND: 'We could not find what you were looking for.',
  INVALID_INPUT: 'Please check the highlighted fields and try again.',
  VALIDATION_FAILED: 'Some required information is missing. Check the highlighted items.',
  CONFLICT: 'That action conflicts with the current state. Refresh and try again.',
  RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
  MFA_REQUIRED: 'Admin actions require a verified second factor.',
  REAUTH_REQUIRED: 'Please confirm your password again before deleting your account.',
  INTERNAL: 'Something went wrong on our side. Please try again.',
};

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly details: unknown;

  constructor(code: AppErrorCode, message?: string, details?: unknown) {
    super(message ?? DEFAULT_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** SQLSTATE / PostgREST codes → application meaning. */
const POSTGRES_CODE_MAP: Record<string, AppErrorCode> = {
  '42501': 'FORBIDDEN',
  '23505': 'CONFLICT',
  '23503': 'INVALID_INPUT',
  '23514': 'INVALID_INPUT',
  '23502': 'INVALID_INPUT',
  '22P02': 'INVALID_INPUT',
  '22001': 'INVALID_INPUT',
  PGRST116: 'NOT_FOUND',
  PGRST301: 'AUTH_REQUIRED',
  '429': 'RATE_LIMITED',
};

const ERROR_TOKENS = Object.keys(DEFAULT_MESSAGES) as AppErrorCode[];

/**
 * GoTrue speaks prose, not codes. These patterns are the seam between its
 * messages and our error vocabulary; the exact strings come from the GoTrue
 * localisation file and are covered by tests.
 */
const AUTH_MESSAGE_PATTERNS: Array<[RegExp, AppErrorCode]> = [
  [/invalid login credentials/i, 'INVALID_CREDENTIALS'],
  [/invalid credentials/i, 'INVALID_CREDENTIALS'],
  [/email not confirmed/i, 'EMAIL_UNVERIFIED'],
  [/email address not confirmed/i, 'EMAIL_UNVERIFIED'],
  [/user already registered/i, 'CONFLICT'],
  [/password should be at least|password is too short|weak password/i, 'INVALID_INPUT'],
  [/password should contain|password must contain/i, 'INVALID_INPUT'],
  [/email rate limit|over_email_send_rate_limit|too many requests|rate limit/i, 'RATE_LIMITED'],
  [/token has expired|invalid or has expired|link is invalid|otp_expired/i, 'LINK_EXPIRED'],
  [/signups not allowed|signup is disabled/i, 'FORBIDDEN'],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Normalises any thrown value into an `AppError`.
 * Unknown shapes deliberately collapse to INTERNAL — never leak internals.
 */
export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (!isRecord(error)) return new AppError('INTERNAL', undefined, error);

  const rawMessage = typeof error.message === 'string' ? error.message : '';
  const code = typeof error.code === 'string' ? error.code : undefined;
  const status = typeof error.status === 'number' ? error.status : undefined;

  if (error.name === 'AuthSessionMissingError') {
    return new AppError('AUTH_REQUIRED', undefined, error);
  }

  // 1. Explicit RPC tokens win: RAISE EXCEPTION 'CONFLICT: ...'
  const token = ERROR_TOKENS.find((candidate) => rawMessage.startsWith(candidate));
  if (token) {
    // Validation and conflict messages are written by our own RPCs for humans,
    // and they carry the actionable part ("the note must be at least 20
    // characters"). Keep it instead of flattening to the generic default.
    if (token === 'VALIDATION_FAILED' || token === 'CONFLICT') {
      const detail = rawMessage.slice(token.length).replace(/^:\s*/, '').trim();
      if (detail) return new AppError(token, detail, error);
    }
    return new AppError(token, undefined, error);
  }

  // 2. GoTrue prose
  for (const [pattern, mapped] of AUTH_MESSAGE_PATTERNS) {
    if (pattern.test(rawMessage)) return new AppError(mapped, undefined, error);
  }

  // 3. Postgres / PostgREST error codes
  if (code && POSTGRES_CODE_MAP[code]) {
    return new AppError(POSTGRES_CODE_MAP[code], undefined, error);
  }

  // GoTrue reports auth failures as string codes rather than SQLSTATEs.
  if (code === 'invalid_credentials') return new AppError('INVALID_CREDENTIALS', undefined, error);
  if (code === 'email_not_confirmed') return new AppError('EMAIL_UNVERIFIED', undefined, error);
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return new AppError('RATE_LIMITED', undefined, error);
  }
  if (code === 'otp_expired' || code === 'flow_state_expired') {
    return new AppError('LINK_EXPIRED', undefined, error);
  }

  // 4. HTTP status from GoTrue or the network layer
  if (status === 401) return new AppError('AUTH_REQUIRED', undefined, error);
  if (status === 403) return new AppError('FORBIDDEN', undefined, error);
  if (status === 404) return new AppError('NOT_FOUND', undefined, error);
  if (status === 429) return new AppError('RATE_LIMITED', undefined, error);

  return new AppError('INTERNAL', undefined, error);
}

/**
 * Retry policy for TanStack Query.
 * Permission and validation failures are deterministic — retrying wastes time
 * and can amplify load during an incident.
 */
export function isRetryable(error: unknown): boolean {
  const normalized = toAppError(error);
  return normalized.code === 'INTERNAL';
}
