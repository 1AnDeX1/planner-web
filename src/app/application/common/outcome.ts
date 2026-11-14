import { AppError } from '../../domain/common/app-error';

/** The result of a command the UI waits for: the failure is returned, not thrown or stored. */
export type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: AppError };
