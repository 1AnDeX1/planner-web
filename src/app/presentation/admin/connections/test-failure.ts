import { TranslocoService } from '@jsverse/transloco';
import { AppError } from '../../../domain/common/app-error';
import { describeError, translateIfKnown } from '../../shared/error-message';

export interface TestFailureText {
  /** What went wrong, in words. */
  readonly text: string;
  /** What to fix (`connections.hint.<code>`), when there is advice for that code. */
  readonly hint: string | null;
  /** Only for a code nobody knows: the trace id is the handle for support. */
  readonly traceId: string | null;
}

/**
 * Explains a failed connection check by its code: the reason (`errors.<code>`) and what to do
 * (`connections.hint.<code>`). Never shows addresses or exception texts.
 */
export function describeTestFailure(
  transloco: TranslocoService,
  code: string | null,
): TestFailureText {
  const error = new AppError({ status: 0, code: code ?? 'unknown' });
  const message = describeError(transloco, error);
  const hint = code === null ? null : translateIfKnown(transloco, `connections.hint.${code}`);
  return { text: message.text, hint, traceId: message.traceId };
}
