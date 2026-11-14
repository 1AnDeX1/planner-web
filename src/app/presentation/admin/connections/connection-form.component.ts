import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConnectionsStore } from '../../../application/projects/connections.store';
import { AppError, FieldErrors } from '../../../domain/common/app-error';
import { Connection, TrackerType, formProfile } from '../../../domain/projects/connection';
import { describeError, describeFieldError } from '../../shared/error-message';

export type ConnectionFormMode = 'create' | 'replace';

type FormField = 'displayName' | 'baseUrl' | 'email' | 'token';

/** The names the API may use for each field (the contract does not say how nested credentials are named). */
const FIELD_KEYS: Readonly<Record<FormField, readonly string[]>> = {
  displayName: ['displayName'],
  baseUrl: ['baseUrl'],
  email: ['email', 'credentials.email', 'credentials'],
  token: ['token', 'credentials.token'],
};

/**
 * The form of a connection: creating one, or replacing the credentials of an existing one. The
 * secret is write-only: it lives in the input only while the user types it, is not put in any
 * signal or store, and the input is emptied after every submit, whether it worked or not.
 */
@Component({
  selector: 'app-connection-form',
  imports: [MatButton, MatFormField, MatHint, MatInput, MatLabel, TranslocoPipe],
  templateUrl: './connection-form.component.html',
  styleUrl: './connection-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionFormComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly store = inject(ConnectionsStore);

  readonly trackerType = input.required<TrackerType>();
  readonly mode = input<ConnectionFormMode>('create');
  /** The connection whose credentials are replaced (mode `replace`). */
  readonly connectionId = input<string | null>(null);

  readonly saved = output<Connection>();
  readonly cancelled = output<void>();

  protected readonly profile = computed(() => formProfile(this.trackerType()));
  protected readonly saving = this.store.saving;

  protected readonly displayName = signal('');
  protected readonly baseUrl = linkedSignal(() => this.profile().defaultBaseUrl);
  protected readonly email = signal('');
  protected readonly failure = signal<AppError | null>(null);
  private readonly localErrors = signal<FieldErrors>({});

  private readonly tokenInput = viewChild<ElementRef<HTMLInputElement>>('tokenInput');
  /** What the user typed in the secret field. A plain field, not a signal: nothing renders it. */
  private secret = '';

  protected readonly errors = computed<FieldErrors>(() => ({
    ...this.localErrors(),
    ...(this.failure()?.fieldErrors ?? {}),
  }));

  protected readonly generalMessage = computed(() => {
    const failure = this.failure();
    if (failure === null) {
      return null;
    }
    const known = Object.keys(failure.fieldErrors);
    const explained = known.every((key) => this.fieldOf(key) !== null);
    // A field error is shown beside its field; anything else is explained here.
    return known.length > 0 && explained ? null : describeError(this.transloco, failure);
  });

  protected messages(field: FormField): readonly string[] {
    const errors = this.errors();
    const codes = FIELD_KEYS[field].flatMap((key) => errors[key] ?? []);
    return [...new Set(codes)].map((code) => describeFieldError(this.transloco, code));
  }

  protected onToken(value: string): void {
    this.secret = value;
  }

  protected async submit(): Promise<void> {
    const profile = this.profile();
    const replace = this.mode() === 'replace';
    const local: Record<string, string[]> = {};
    const require = (key: string, value: string): void => {
      if (value.trim() === '') {
        local[key] = ['required'];
      }
    };
    if (!replace) {
      require('displayName', this.displayName());
      require('baseUrl', this.baseUrl());
    }
    if (profile.needsCredentials || replace) {
      require('email', this.email());
      require('token', this.secret);
    }
    this.localErrors.set(local);
    this.failure.set(null);
    if (Object.keys(local).length > 0) {
      return;
    }

    const credentials =
      profile.needsCredentials || replace
        ? { email: this.email().trim(), token: this.secret }
        : null;
    const id = this.connectionId();
    const outcome =
      replace && id !== null && credentials !== null
        ? await this.store.replaceCredentials(id, credentials)
        : await this.store.create({
            trackerType: this.trackerType(),
            displayName: this.displayName().trim(),
            baseUrl: this.baseUrl().trim(),
            authMode: profile.authMode,
            credentials,
          });
    // Whatever happened, the secret does not stay on the screen or in this component.
    this.clearSecret();
    if (outcome.ok) {
      this.saved.emit(outcome.value);
    } else {
      this.failure.set(outcome.error);
    }
  }

  private clearSecret(): void {
    this.secret = '';
    const input = this.tokenInput();
    if (input !== undefined) {
      input.nativeElement.value = '';
    }
  }

  private fieldOf(key: string): FormField | null {
    const fields: readonly FormField[] = ['displayName', 'baseUrl', 'email', 'token'];
    return fields.find((field) => FIELD_KEYS[field].includes(key)) ?? null;
  }
}
