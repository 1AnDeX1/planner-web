/** Stable machine-readable error code, e.g. `project.not_found` (contract/docs/error-codes.md). */
export type AppErrorCode = string;

/** Field name (camelCase) to field error codes, e.g. `{ password: ['required'] }`. */
export type FieldErrors = Readonly<Record<string, readonly string[]>>;

export const NETWORK_UNAVAILABLE: AppErrorCode = 'network.unavailable';
export const CLIENT_UNEXPECTED: AppErrorCode = 'client.unexpected';

/**
 * Extra members some problem answers carry (error-codes.md). They are for showing only: they are
 * never logged or stored.
 */
export interface ProblemExtras {
  /** `tracker.validation_failed`: what the tracker said. */
  readonly trackerMessages?: readonly string[];
  /** `tracker.issue_type_not_found`: the issue types the project of the tracker has. */
  readonly availableIssueTypes?: readonly string[];
  /** `forecast.issue_created_not_linked`: the key of the issue that does exist. */
  readonly issueKey?: string;
  /**
   * `sprint_plan.no_forecastable_items`: why no task of the plan can take part, as it was sent
   * (the feature that shows it checks the entries).
   */
  readonly excluded?: readonly unknown[];
}

export interface AppErrorInit extends ProblemExtras {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly fieldErrors?: FieldErrors;
  readonly retryAfterSeconds?: number;
  readonly traceId?: string;
}

/**
 * The only error type that ports throw and stores keep. It carries no data of the user: a code, an
 * HTTP status, support identifiers and, for a few codes, the extra members of `ProblemExtras`.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly fieldErrors: FieldErrors;
  readonly retryAfterSeconds?: number;
  readonly traceId?: string;
  readonly extras: ProblemExtras;

  constructor(init: AppErrorInit) {
    super(init.code);
    this.name = 'AppError';
    this.status = init.status;
    this.code = init.code;
    this.fieldErrors = init.fieldErrors ?? {};
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.traceId = init.traceId;
    this.extras = {
      trackerMessages: init.trackerMessages,
      availableIssueTypes: init.availableIssueTypes,
      issueKey: init.issueKey,
      excluded: init.excluded,
    };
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
