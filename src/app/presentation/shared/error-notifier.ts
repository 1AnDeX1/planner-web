import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { AppError, isForbidden } from '../../domain/common/app-error';
import { describeError } from './error-message';

const SNACKBAR_MS = 8000;

/** Shows unexpected API errors as a snackbar and sends "no access" / "not found" to their pages. */
@Injectable({ providedIn: 'root' })
export class ErrorNotifier {
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);

  /** Text by `errors.<code>`; an unknown code gives the general text plus the trace id. */
  notify(error: AppError): void {
    const { text, traceId } = describeError(this.transloco, error);
    const message =
      traceId === null
        ? text
        : `${text} ${this.transloco.translate('common.traceId', { id: traceId })}`;
    this.snackBar.open(message, this.transloco.translate('common.close'), {
      duration: SNACKBAR_MS,
    });
  }

  /**
   * For a failure while opening a page: 403 goes to `/403`, 404 to `/404`, anything else is a
   * snackbar. (A 401 is handled by the auth interceptor and never gets here.)
   */
  handlePageError(error: AppError): void {
    if (isForbidden(error)) {
      void this.router.navigateByUrl('/403');
    } else if (error.status === 404) {
      void this.router.navigateByUrl('/404');
    } else {
      this.notify(error);
    }
  }
}
