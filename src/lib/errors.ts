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
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL';

const DEFAULT_MESSAGES: Record<AppErrorCode, string> = {
  AUTH_REQUIRED: 'Please sign in to continue.',
  EMAIL_UNVERIFIED: 'Please verify your email address to continue.',
  FORBIDDEN: 'You do not have permission to do that.',
  NOT_FOUND: 'We could not find what you were looking for.',
  INVALID_INPUT: 'Please check the highlighted fields and try again.',
  CONFLICT: 'That action conflicts with the current state. Refresh and try again.',
  RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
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
  if (token) return new AppError(token, undefined, error);

  // 2. Postgres / PostgREST error codes
  if (code && POSTGRES_CODE_MAP[code]) {
    return new AppError(POSTGRES_CODE_MAP[code], undefined, error);
  }

  // 3. HTTP status from GoTrue or the network layer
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
