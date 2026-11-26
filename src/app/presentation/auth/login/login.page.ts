import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SessionStore } from '../../../application/auth/session.store';
import { MetaStore } from '../../../application/system/meta.store';
import { sanitizeReturnUrl } from '../../../domain/auth/return-url';
import { AppError, asAppError, isRateLimited } from '../../../domain/common/app-error';
import { ErrorMessage, describeError, describeFieldError } from '../../shared/error-message';
import { RetryCountdownComponent } from '../../shared/retry-countdown/retry-countdown.component';
import { applyFieldErrors, fieldCodes, markMissing } from '../form-errors';

/** The auth endpoints allow 10 requests a minute: the wait when the server sends no `Retry-After`. */
const FALLBACK_RETRY_SECONDS = 60;

@Component({
  selector: 'app-login-page',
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
  templateUrl: './login.page.html',
  styleUrl: '../auth-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage implements OnInit {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly meta = inject(MetaStore);

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
  });

  protected readonly submitting = signal(false);
  protected readonly generalError = signal<ErrorMessage | null>(null);
  /** Seconds to wait after a 429; the button stays disabled until the countdown ends. */
  protected readonly retryAfter = signal<number | null>(null);
  protected readonly blocked = computed(() => this.submitting() || this.retryAfter() !== null);

  /** The "Register" link is shown only when the server says registration is open. */
  protected readonly registrationOpen = this.meta.registrationOpen;

  protected readonly codes = fieldCodes;

  ngOnInit(): void {
    if (this.meta.status() === 'idle') {
      void this.meta.load();
    }
  }

  protected fieldText(code: string): string {
    return describeFieldError(this.transloco, code);
  }

  protected async submit(): Promise<void> {
    if (this.blocked()) {
      return;
    }
    this.generalError.set(null);
    if (markMissing(this.form, ['email', 'password'])) {
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    try {
      await this.session.login({ email: email.trim(), password });
      this.form.controls.password.reset('');
      const target = sanitizeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
      await this.router.navigateByUrl(target ?? '/');
    } catch (error) {
      // The password never stays in the form after an attempt.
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
    // `auth.invalid_credentials` and `auth.locked_out` end up here: a general text by form.
    this.generalError.set(describeError(this.transloco, error));
  }
}
