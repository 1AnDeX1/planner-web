import { HttpErrorResponse } from '@angular/common/http';
import {
  AppError,
  CLIENT_UNEXPECTED,
  FieldErrors,
  NETWORK_UNAVAILABLE,
  isAppError,
} from '../../domain/common/app-error';

function parseBody(body: unknown): Record<string, unknown> | null {
  let value = body;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseFieldErrors(value: unknown): FieldErrors {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, readonly string[]> = {};
  for (const [field, codes] of Object.entries(value)) {
    if (Array.isArray(codes)) {
      result[field] = codes.filter((code): code is string => typeof code === 'string');
    }
  }
  return result;
}

function parseTexts(value: unknown): readonly string[] | undefined {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : undefined;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (header === null || !/^\s*\d+\s*$/.test(header)) {
    return undefined;
  }
  return Number.parseInt(header, 10);
}

/**
 * Maps a failed HTTP response to an `AppError`. Never throws, whatever the body looks like.
 * An already-parsed object, a JSON string or anything else are all accepted as the body.
 */
export function mapHttpError(error: HttpErrorResponse): AppError {
  if (error.status === 0) {
    return new AppError({ status: 0, code: NETWORK_UNAVAILABLE });
  }
  const problem = parseBody(error.error);
  const code = typeof problem?.['code'] === 'string' && problem['code'] ? problem['code'] : null;
  const traceId = typeof problem?.['traceId'] === 'string' ? problem['traceId'] : undefined;
  return new AppError({
    status: error.status,
    code: code ?? `http.${error.status}`,
    fieldErrors: parseFieldErrors(problem?.['errors']),
    retryAfterSeconds: parseRetryAfter(error.headers?.get('Retry-After') ?? null),
    traceId,
    trackerMessages: parseTexts(problem?.['trackerMessages']),
    availableIssueTypes: parseTexts(problem?.['availableIssueTypes']),
    issueKey: typeof problem?.['issueKey'] === 'string' ? problem['issueKey'] : undefined,
    excluded: Array.isArray(problem?.['excluded']) ? problem['excluded'] : undefined,
  });
}

/**
 * Same as `mapHttpError`, but also reads bodies delivered as a `Blob`: the generated client
 * requests every response as a blob, so error bodies arrive that way.
 */
export async function toAppError(error: unknown): Promise<AppError> {
  if (isAppError(error)) {
    return error;
  }
  if (!(error instanceof HttpErrorResponse)) {
    return new AppError({ status: 0, code: CLIENT_UNEXPECTED });
  }
  if (error.error instanceof Blob) {
    let text: string;
    try {
      text = await error.error.text();
    } catch {
      text = '';
    }
    return mapHttpError(
      new HttpErrorResponse({
        error: text,
        headers: error.headers,
        status: error.status,
        statusText: error.statusText,
      }),
    );
  }
  return mapHttpError(error);
}
