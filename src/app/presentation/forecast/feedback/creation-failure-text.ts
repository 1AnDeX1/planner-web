import { TranslocoService } from '@jsverse/transloco';
import { AppError } from '../../../domain/common/app-error';
import { describeError, translateIfKnown } from '../../shared/error-message';

/**
 * The text of a failed creation. Some codes mean something more precise here than elsewhere
 * (`trackerIssue.error.<code>`); the rest use the common `errors.<code>`. A failure with an unknown
 * outcome that is not a tracker code (no answer at all) says so rather than "try again".
 */
export function describeCreationError(
  transloco: TranslocoService,
  error: AppError,
  unknownOutcome: boolean,
): string {
  const own = translateIfKnown(transloco, `trackerIssue.error.${error.code}`);
  if (own !== null) {
    return own;
  }
  if (unknownOutcome) {
    return transloco.translate('trackerIssue.error.noAnswer');
  }
  const { text, traceId } = describeError(transloco, error);
  return traceId === null
    ? text
    : `${text} ${transloco.translate('common.traceId', { id: traceId })}`;
}
