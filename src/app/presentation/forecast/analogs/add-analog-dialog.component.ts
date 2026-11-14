import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatDialogRef } from '@angular/material/dialog';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  IssueSearchStore,
  SEARCH_MAX_LENGTH,
} from '../../../application/forecasts/issue-search.store';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { IssueSearchItem } from '../../../domain/forecasts/issue';
import { DurationText } from '../../shared/duration-text';
import { describeError } from '../../shared/error-message';

export interface AddAnalogDialogData {
  readonly projectId: string;
  /** Issues that are already analogs of the forecast (also the excluded ones). */
  readonly existingIds: readonly string[];
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

/** The result is the chosen issue, or nothing when the dialog was closed. */
export type AddAnalogDialogResult = IssueSearchItem | undefined;

/** Finds a completed issue by key or name; one that is already an analog cannot be picked. */
@Component({
  selector: 'app-add-analog-dialog',
  imports: [
    FormsModule,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatHint,
    MatInput,
    MatLabel,
    MatProgressBar,
    TranslocoPipe,
  ],
  providers: [IssueSearchStore],
  templateUrl: './add-analog-dialog.component.html',
  styleUrl: './add-analog-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddAnalogDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<AddAnalogDialogComponent, AddAnalogDialogResult>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  protected readonly data = inject<AddAnalogDialogData>(MAT_DIALOG_DATA);
  protected readonly search = inject(IssueSearchStore);

  protected readonly maxLength = SEARCH_MAX_LENGTH;
  protected readonly query = signal('');

  protected readonly existing = computed(() => new Set(this.data.existingIds));
  protected readonly rows = computed(() =>
    this.search.results().map((item) => ({
      item,
      inList: this.existing().has(item.issueId),
      completed: formatDate(item.completedAt),
      activeTime: this.durations.format(
        item.activeMinutes,
        this.data.unit,
        this.data.workdayMinutes,
      ),
    })),
  );
  protected readonly errorText = computed(() => {
    const error = this.search.error();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  protected typed(text: string): void {
    this.query.set(text);
    this.search.search(this.data.projectId, text);
  }

  protected pick(item: IssueSearchItem): void {
    if (!this.existing().has(item.issueId)) {
      this.dialogRef.close(item);
    }
  }
}
