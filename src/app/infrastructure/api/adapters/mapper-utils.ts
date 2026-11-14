import { AppError, CLIENT_UNEXPECTED } from '../../../domain/common/app-error';

/** The value if it is one of `allowed`, otherwise `null` (generated nullable enums are typed loosely). */
export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return allowed.find((item) => item === value) ?? null;
}

/** The server sent a shape this client does not know: nothing sensible can be shown. */
export function unexpected(): never {
  throw new AppError({ status: 0, code: CLIENT_UNEXPECTED });
}

export function required<T>(value: T | null): T {
  return value === null ? unexpected() : value;
}

/** A date-time as a `Date`, or `null` when it is absent or not a date. */
export function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}
