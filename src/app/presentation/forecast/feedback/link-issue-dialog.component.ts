import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastLinkStore } from '../../../application/feedback/forecast-link.store';
import {
  IssueSearchStore,
  SEARCH_MAX_LENGTH,
} from '../../../application/forecasts/issue-search.store';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { IssueSearchItem } from '../../../domain/forecasts/issue';
import { DurationText } from '../../shared/duration-text';
import { describeError, describeFieldError } from '../../shared/error-message';

export interface LinkIssueDialogData {
  readonly projectId: string;
  readonly forecastId: string;
  /** The key the forecast is linked to now, if any: it is not offered again. */
  readonly currentKey: string | null;
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

/** `PREFIX-123`, as the API wants it (it trims and upper-cases the key itself). */
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;

/**
 * Picks the issue a forecast is linked to. The search finds completed issues of the project (for one
 * with logged time, that time becomes the fact at once); a key that is typed in links an issue that
 * may not be done yet. The link is made here, so a refusal of the API is shown next to what was typed and the
 * dialog stays open; success closes it.
 */
@Component({
  selector: 'app-link-issue-dialog',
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
  templateUrl: './link-issue-dialog.component.html',
  styleUrl: './link-issue-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LinkIssueDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<LinkIssueDialogComponent, boolean>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly links = inject(ForecastLinkStore);
  protected readonly data = inject<LinkIssueDialogData>(MAT_DIALOG_DATA);
  protected readonly search = inject(IssueSearchStore);

  protected readonly maxLength = SEARCH_MAX_LENGTH;
  protected readonly query = signal('');
  protected readonly busy = this.links.busy;

  private readonly currentKey = computed(() => this.data.currentKey?.toUpperCase() ?? null);

  /** The typed text, when it is shaped like a key and is not the key the forecast already has. */
  protected readonly typedKey = computed(() => {
    const text = this.query().trim();
    const key = ISSUE_KEY.test(text) ? text.toUpperCase() : null;
    return key !== null && key !== this.currentKey() ? key : null;
  });

  protected readonly rows = computed(() =>
    this.search
      .results()
      .filter((item) => item.key.toUpperCase() !== this.currentKey())
      .map((item) => ({
        item,
        completed: formatDate(item.completedAt),
        targetTime: this.durations.format(
          item.targetMinutes,
          this.data.unit,
          this.data.workdayMinutes,
        ),
      })),
  );

  protected readonly searchProblem = computed(() => {
    const error = this.search.error();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  /** Why the link was refused: the field error of the key first, then the code of the error. */
  protected readonly linkProblem = computed(() => {
    const error = this.links.error();
    if (error === null) {
      return null;
    }
    const codes = error.fieldErrors['issueKey'];
    return codes !== undefined && codes.length > 0
      ? describeFieldError(this.transloco, codes[0])
      : describeError(this.transloco, error).text;
  });

  protected typed(text: string): void {
    this.query.set(text);
    this.links.clearError();
    this.search.search(this.data.projectId, text);
  }

  protected pick(item: IssueSearchItem): Promise<void> {
    return this.link(item.key);
  }

  protected byKey(): Promise<void> {
    const key = this.typedKey();
    return key === null ? Promise.resolve() : this.link(key);
  }

  private async link(key: string): Promise<void> {
    const linked = await this.links.link(this.data.projectId, this.data.forecastId, key);
    if (linked) {
      this.dialogRef.close(true);
    }
  }
}
