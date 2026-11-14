import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogClose,
  MatDialogActions,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

/** Translation keys of a confirmation; the texts live in uk.json. */
export interface ConfirmDialogRequest {
  readonly titleKey: string;
  readonly messageKey: string;
  readonly confirmKey: string;
  readonly cancelKey?: string;
  /** Values for the `{{ }}` placeholders of the message. */
  readonly params?: Readonly<Record<string, string | number>>;
}

interface ConfirmDialogData {
  readonly title: string;
  readonly message: string;
  readonly confirm: string;
  readonly cancel: string;
}

/** A question with two answers. The dialog is modal and returns focus to what opened it. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [MatButton, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p class="message">{{ data.message }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">{{ data.cancel }}</button>
      <button mat-flat-button type="button" [mat-dialog-close]="true" cdkFocusInitial>
        {{ data.confirm }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .message {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}

/** Opens `ConfirmDialogComponent`; resolves to `true` only when the user confirms. */
@Injectable({ providedIn: 'root' })
export class ConfirmDialog {
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  async confirm(request: ConfirmDialogRequest): Promise<boolean> {
    const data: ConfirmDialogData = {
      title: this.transloco.translate(request.titleKey, request.params),
      message: this.transloco.translate(request.messageKey, request.params),
      confirm: this.transloco.translate(request.confirmKey),
      cancel: this.transloco.translate(request.cancelKey ?? 'common.cancel'),
    };
    const reference = this.dialog.open(ConfirmDialogComponent, { data, width: '420px' });
    return (await firstValueFrom(reference.afterClosed())) === true;
  }
}
