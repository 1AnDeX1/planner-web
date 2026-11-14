import { TranslocoService } from '@jsverse/transloco';
import { AppError } from '../../domain/common/app-error';

export interface ErrorMessage {
  readonly text: string;
  /** Set only for an unknown code: then the trace id is the only handle support has. */
  readonly traceId: string | null;
}

export function translateIfKnown(transloco: TranslocoService, key: string): string | null {
  const text = transloco.translate(key);
  return text && text !== key ? text : null;
}

/** Text of an API error: `errors.<code>`; an unknown code gives `errors.unknown` and the trace id. */
export function describeError(transloco: TranslocoService, error: AppError | null): ErrorMessage {
  const known = error?.code ? translateIfKnown(transloco, `errors.${error.code}`) : null;
  if (known !== null) {
    return { text: known, traceId: null };
  }
  return { text: transloco.translate('errors.unknown'), traceId: error?.traceId ?? null };
}

/** Text of a field error code (`fieldErrors.<code>`); an unknown code gets a generic text. */
export function describeFieldError(transloco: TranslocoService, code: string): string {
  return (
    translateIfKnown(transloco, `fieldErrors.${code}`) ?? transloco.translate('fieldErrors.invalid')
  );
}
