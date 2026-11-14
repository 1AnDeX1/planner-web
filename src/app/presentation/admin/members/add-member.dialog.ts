import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MembersStore } from '../../../application/admin/members.store';
import { ProjectRole } from '../../../domain/auth/role';
import { AppError } from '../../../domain/common/app-error';
import { describeError, describeFieldError } from '../../shared/error-message';

const ROLES: readonly ProjectRole[] = ['developer', 'teamLead'];

/**
 * Asks for the e-mail and the role of a new member. The address stays in this component until the
 * request is sent: it is not stored, logged or put in an address. The dialog is opened from the
 * members page, so it sees the same `MembersStore`.
 */
@Component({
  selector: 'app-add-member-dialog',
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'members.addDialog.title' | transloco }}</h2>
    <form (submit)="submit($event)" novalidate>
      <mat-dialog-content>
        <p class="hint">{{ 'members.addDialog.hint' | transloco }}</p>
        <mat-form-field appearance="outline" class="field">
          <mat-label>{{ 'members.addDialog.email' | transloco }}</mat-label>
          <input
            matInput
            #address
            type="email"
            name="email"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            [value]="email()"
            [attr.aria-invalid]="emailMessages().length > 0"
            (input)="email.set(address.value)"
          />
        </mat-form-field>
        @for (message of emailMessages(); track message) {
          <p class="field-error" role="alert">{{ message }}</p>
        }
        <mat-form-field appearance="outline" class="field">
          <mat-label>{{ 'members.addDialog.role' | transloco }}</mat-label>
          <mat-select [value]="role()" (selectionChange)="role.set($event.value)">
            @for (item of roles; track item) {
              <mat-option [value]="item">{{ 'shell.role.' + item | transloco }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @for (message of roleMessages(); track message) {
          <p class="field-error" role="alert">{{ message }}</p>
        }
        @if (errorMessage(); as message) {
          <p class="field-error" role="alert">{{ message }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="false" [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button mat-flat-button type="submit" [disabled]="!canSubmit()">
          {{ 'members.addDialog.submit' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .hint {
      margin: 0 0 16px;
      color: var(--mat-sys-on-surface-variant);
    }

    .field {
      display: block;
      width: 100%;
    }

    .field-error {
      margin: 0 0 12px;
      color: var(--mat-sys-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddMemberDialog {
  private readonly store = inject(MembersStore);
  private readonly reference = inject<MatDialogRef<AddMemberDialog, boolean>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);

  protected readonly roles = ROLES;
  protected readonly email = signal('');
  protected readonly role = signal<ProjectRole>('developer');
  protected readonly busy = signal(false);
  private readonly error = signal<AppError | null>(null);

  protected readonly canSubmit = computed(() => this.email().trim() !== '' && !this.busy());

  protected readonly emailMessages = computed(() => this.fieldMessages('email'));
  protected readonly roleMessages = computed(() => this.fieldMessages('role'));

  /** A problem that is not about one field: no such user, already a member, the network. */
  protected readonly errorMessage = computed(() => {
    const error = this.error();
    return error === null || Object.keys(error.fieldErrors).length > 0
      ? null
      : describeError(this.transloco, error).text;
  });

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canSubmit()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.add(this.email(), this.role());
    this.busy.set(false);
    if (outcome.ok) {
      this.reference.close(true);
    } else {
      this.error.set(outcome.error);
    }
  }

  private fieldMessages(field: string): readonly string[] {
    return (this.error()?.fieldErrors[field] ?? []).map((code) =>
      describeFieldError(this.transloco, code),
    );
  }
}
