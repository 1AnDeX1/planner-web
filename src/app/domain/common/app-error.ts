/** Stable machine-readable error code, e.g. `project.not_found` (contract/docs/error-codes.md). */
export type AppErrorCode = string;

/** Field name (camelCase) to field error codes, e.g. `{ password: ['required'] }`. */
export type FieldErrors = Readonly<Record<string, readonly string[]>>;

export const NETWORK_UNAVAILABLE: AppErrorCode = 'network.unavailable';
export const CLIENT_UNEXPECTED: AppErrorCode = 'client.unexpected';

export interface AppErrorInit {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly fieldErrors?: FieldErrors;
  readonly retryAfterSeconds?: number;
  readonly traceId?: string;
}

/**
 * The only error type that ports throw and stores keep.
 * It deliberately carries no user data: only a code, an HTTP status and support identifiers.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly fieldErrors: FieldErrors;
  readonly retryAfterSeconds?: number;
  readonly traceId?: string;

  constructor(init: AppErrorInit) {
    super(init.code);
    this.name = 'AppError';
    this.status = init.status;
    this.code = init.code;
    this.fieldErrors = init.fieldErrors ?? {};
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.traceId = init.traceId;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Wraps anything that is not an AppError (a programming error, for instance) into one. */
export function asAppError(value: unknown): AppError {
  return isAppError(value) ? value : new AppError({ status: 0, code: CLIENT_UNEXPECTED });
}

export function isUnauthorized(error: AppError): boolean {
  return error.status === 401;
}

export function isForbidden(error: AppError): boolean {
  return error.status === 403;
}

export function isRateLimited(error: AppError): boolean {
  return error.status === 429 || error.code === 'rate.limited';
}
