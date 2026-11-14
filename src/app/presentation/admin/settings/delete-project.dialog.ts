import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ProjectAdminStore } from '../../../application/admin/project-admin.store';
import { confirmKeyMatches } from '../../../domain/admin/project-delete';
import { AppError } from '../../../domain/common/app-error';
import { describeError, describeFieldError } from '../../shared/error-message';

export interface DeleteProjectData {
  readonly projectId: string;
  readonly name: string;
  /** The tracker key of the project: what the user has to type. */
  readonly key: string;
}

/**
 * The last question before a project is deleted for good. The button works only after the exact
 * key of the project is typed. Cancelling changes nothing. The typed key goes to the server and
 * is not kept anywhere else. The dialog is opened from the settings page, so it sees its store.
 */
@Component({
  selector: 'app-delete-project-dialog',
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatHint,
    MatInput,
    MatLabel,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ 'projectSettings.deleteDialog.title' | transloco: { name: data.name } }}
    </h2>
    <form (submit)="submit($event)" novalidate>
      <mat-dialog-content>
        <p class="lead">{{ 'projectSettings.deleteDialog.willDelete' | transloco }}</p>
        <ul class="consequences">
          <li>{{ 'projectSettings.deleteDialog.items.issues' | transloco }}</li>
          <li>{{ 'projectSettings.deleteDialog.items.forecasts' | transloco }}</li>
          <li>{{ 'projectSettings.deleteDialog.items.runs' | transloco }}</li>
          <li>{{ 'projectSettings.deleteDialog.items.members' | transloco }}</li>
        </ul>
        <p class="stays">{{ 'projectSettings.deleteDialog.stays' | transloco }}</p>

        <mat-form-field appearance="outline" class="field">
          <mat-label>{{
            'projectSettings.deleteDialog.keyLabel' | transloco: { key: data.key }
          }}</mat-label>
          <input
            matInput
            #typed
            name="confirm-key"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            [value]="key()"
            [attr.aria-invalid]="messages().length > 0"
            (input)="change(typed.value)"
          />
          <mat-hint>{{ 'projectSettings.deleteDialog.keyHint' | transloco }}</mat-hint>
        </mat-form-field>
        @for (message of messages(); track message) {
          <p class="field-error" role="alert">{{ message }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [disabled]="busy()" (click)="cancel()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button mat-flat-button type="submit" class="danger" [disabled]="!canDelete()">
          {{ 'projectSettings.deleteDialog.confirm' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .lead {
      margin: 0 0 8px;
      font-weight: 500;
    }

    .consequences {
      margin: 0 0 12px;
      padding-left: 20px;
    }

    .stays {
      margin: 0 0 16px;
      color: var(--mat-sys-on-surface-variant);
    }

    .field {
      display: block;
      width: 100%;
    }

    .field-error {
      margin: 8px 0 0;
      color: var(--mat-sys-error);
    }

    .danger:not([disabled]) {
      --mdc-filled-button-container-color: var(--mat-sys-error);
      --mdc-filled-button-label-text-color: var(--mat-sys-on-error);
      --mat-button-filled-container-color: var(--mat-sys-error);
      --mat-button-filled-label-text-color: var(--mat-sys-on-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteProjectDialog {
  protected readonly data = inject<DeleteProjectData>(MAT_DIALOG_DATA);
  private readonly store = inject(ProjectAdminStore);
  private readonly reference = inject<MatDialogRef<DeleteProjectDialog, boolean>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);

  protected readonly key = signal('');
  protected readonly busy = signal(false);
  private readonly error = signal<AppError | null>(null);

  protected readonly canDelete = computed(
    () => confirmKeyMatches(this.key(), this.data.key) && !this.busy(),
  );

  /** What the server answered: a key it does not accept is a field error, anything else a general one. */
  protected readonly messages = computed<readonly string[]>(() => {
    const error = this.error();
    if (error === null) {
      return [];
    }
    const codes = error.fieldErrors['confirmKey'] ?? [];
    return codes.length > 0
      ? codes.map((code) => describeFieldError(this.transloco, code))
      : [describeError(this.transloco, error).text];
  });

  protected change(value: string): void {
    this.key.set(value);
    this.error.set(null);
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.reference.close(false);
    }
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canDelete()) {
      return;
    }
    this.busy.set(true);
    this.reference.disableClose = true;
    this.error.set(null);
    const outcome = await this.store.remove(this.data.projectId, this.key().trim());
    this.busy.set(false);
    this.reference.disableClose = false;
    if (outcome.ok) {
      this.reference.close(true);
    } else {
      this.error.set(outcome.error);
    }
  }
}
