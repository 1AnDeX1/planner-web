import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SessionStore } from '../../../application/auth/session.store';
import { sanitizeReturnUrl } from '../../../domain/auth/return-url';
import { AppError, asAppError, isRateLimited } from '../../../domain/common/app-error';
import { ErrorMessage, describeError, describeFieldError } from '../../shared/error-message';
import { RetryCountdownComponent } from '../../shared/retry-countdown/retry-countdown.component';
import { applyFieldErrors, fieldCodes, markMissing } from '../form-errors';

/** The wait when a 429 carries no `Retry-After` (the auth limit is per minute). */
const FALLBACK_RETRY_SECONDS = 60;

/**
 * Registration. The password rules are the server's: no hints are written here, the field shows
 * the error codes the server answers with (`fieldErrors.<code>`).
 */
@Component({
  selector: 'app-register-page',
<<<<<<< Updated upstream
  imports: [
    MatButton,
    MatCard,
    MatError,
    MatFormField,
    MatInput,
    MatLabel,
    ReactiveFormsModule,
    RetryCountdownComponent,
    RouterLink,
    TranslocoPipe,
  ],
=======
  imports: [MatIcon, ReactiveFormsModule, RetryCountdownComponent, RouterLink, TranslocoPipe],
>>>>>>> Stashed changes
  templateUrl: './register.page.html',
  styleUrl: '../auth-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);

  protected readonly form = new FormGroup({
    displayName: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
  });

  protected readonly submitting = signal(false);
  protected readonly generalError = signal<ErrorMessage | null>(null);
  protected readonly retryAfter = signal<number | null>(null);
  protected readonly blocked = computed(() => this.submitting() || this.retryAfter() !== null);

  protected readonly codes = fieldCodes;

  protected fieldText(code: string): string {
    return describeFieldError(this.transloco, code);
  }

  protected async submit(): Promise<void> {
    if (this.blocked()) {
      return;
    }
    this.generalError.set(null);
    if (markMissing(this.form, ['displayName', 'email', 'password'])) {
      return;
    }
    const { displayName, email, password } = this.form.getRawValue();
    this.submitting.set(true);
    try {
      await this.session.register({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
      });
      this.form.controls.password.reset('');
      const target = sanitizeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
      await this.router.navigateByUrl(target ?? '/');
    } catch (error) {
      this.form.controls.password.reset('');
      this.showError(asAppError(error));
    } finally {
      this.submitting.set(false);
    }
  }

  private showError(error: AppError): void {
    if (isRateLimited(error)) {
      this.retryAfter.set(Math.max(1, error.retryAfterSeconds ?? FALLBACK_RETRY_SECONDS));
      return;
    }
    if (error.code === 'validation.failed' && applyFieldErrors(this.form, error.fieldErrors)) {
      return;
    }
    this.generalError.set(describeError(this.transloco, error));
  }
}
