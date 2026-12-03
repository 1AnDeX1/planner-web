import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatRadioButton, MatRadioChange, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { ExclusionReason } from '../../../domain/forecasts/forecast';

export interface ExcludeDialogData {
  readonly key: string;
}

/** The result is the reason, or nothing when the dialog was closed without excluding. */
export type ExcludeDialogResult = ExclusionReason | undefined;

export const EXCLUSION_REASONS: readonly ExclusionReason[] = [
  'otherTechnology',
  'anomaly',
  'tooOld',
  'other',
];

/** Asks why an analog does not fit; "Exclude" stays disabled until a reason is chosen. */
@Component({
  selector: 'app-exclude-dialog',
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatRadioButton,
    MatRadioGroup,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'analogs.excludeDialog.title' | transloco: { key: data.key } }}</h2>
    <mat-dialog-content>
      <mat-radio-group
        class="reasons"
        [attr.aria-label]="'analogs.excludeDialog.reasonLabel' | transloco"
        (change)="choose($event)"
      >
        @for (reason of reasons; track reason) {
          <mat-radio-button [value]="reason">{{
            'analogs.reasons.' + reason | transloco
          }}</mat-radio-button>
        }
      </mat-radio-group>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="undefined">
        {{ 'analogs.excludeDialog.cancel' | transloco }}
      </button>
      <button
        mat-flat-button
        type="button"
        class="confirm"
        [disabled]="reason() === null"
        [mat-dialog-close]="reason()"
      >
        {{ 'analogs.excludeDialog.confirm' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .reasons {
      display: flex;
      flex-direction: column;
    }

    /* A row as high as the target of its radio, so that neighbours do not take each other's. */
    mat-radio-button {
      display: flex;
      align-items: center;
      min-height: 48px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExcludeDialogComponent {
  protected readonly data = inject<ExcludeDialogData>(MAT_DIALOG_DATA);
  protected readonly reasons = EXCLUSION_REASONS;
  protected readonly reason = signal<ExclusionReason | null>(null);

  protected choose(event: MatRadioChange): void {
    const value: unknown = event.value;
    this.reason.set(EXCLUSION_REASONS.find((item) => item === value) ?? null);
  }
}
