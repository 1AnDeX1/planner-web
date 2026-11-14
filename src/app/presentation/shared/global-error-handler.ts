import { ErrorHandler, Injectable, Injector, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Logger } from '../../application/common/logger.port';
import { isAppError } from '../../domain/common/app-error';
import { describeErrorForLog } from '../../domain/common/log-sanitizer';

const SNACKBAR_MS = 8000;
/** The same message is not shown again within this time (a failing loop must not bury the page). */
const REPEAT_WINDOW_MS = 5000;

/**
 * What happens to an error nobody handled (a rejected promise, an exception in a template or a
 * subscription, a failed navigation): one sanitized line goes to the log (no tokens, e-mail
 * addresses or texts; see `describeErrorForLog`), and the user sees the general message
 * (`errors.unknown`) with the trace id when the error has one. The error is not thrown again, so the
 * page stays as it is instead of going blank.
 *
 * The snackbar and the translations are taken from the injector when needed, not in the
 * constructor: the handler is created very early, before they are usable. The snackbar is also
 * imported on demand: the handler is part of the initial bundle, and a static import would put
 * Material's overlay and snack bar into it (about 160 kB, which the budget does not have).
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);
  private readonly logger = inject(Logger);
  private lastMessage = '';
  private lastShownAt = 0;

  handleError(error: unknown): void {
    try {
      this.logger.error(describeErrorForLog(error));
    } catch {
      // Logging must never be the reason for another failure.
    }
    void this.show(error).catch(() => {
      // The notice is a courtesy: if it cannot be shown, the log line above is what is left.
    });
  }

  private async show(error: unknown): Promise<void> {
    const transloco = this.injector.get(TranslocoService);
    const traceId = isAppError(error) && error.traceId ? error.traceId : null;
    const text = transloco.translate('errors.unknown');
    const message =
      traceId === null ? text : `${text} ${transloco.translate('common.traceId', { id: traceId })}`;
    const now = Date.now();
    if (message === this.lastMessage && now - this.lastShownAt < REPEAT_WINDOW_MS) {
      return;
    }
    this.lastMessage = message;
    this.lastShownAt = now;
    const { MatSnackBar } = await import('@angular/material/snack-bar');
    this.injector
      .get(MatSnackBar)
      .open(message, transloco.translate('common.close'), { duration: SNACKBAR_MS });
  }
}
