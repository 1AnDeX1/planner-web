import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BacklogStore, BatchResult } from '../../application/sprints/backlog.store';
import { SprintEditorStore } from '../../application/sprints/sprint-editor.store';
import { SprintTasksStore } from '../../application/sprints/sprint-tasks.store';
import { AppError, isRateLimited } from '../../domain/common/app-error';
import { DurationUnit } from '../../domain/common/duration';
import {
  BACKLOG_TEXT_MAX,
  BacklogBatchItem,
  BacklogIssue,
  BatchOutcome,
  batchOutcome,
} from '../../domain/sprints/backlog';
import { ConfidentToggleComponent } from '../shared/confident-toggle/confident-toggle.component';
import { DurationText } from '../shared/duration-text';
import { describeError, describeFieldError } from '../shared/error-message';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { RetryCountdownComponent } from '../shared/retry-countdown/retry-countdown.component';

export interface AddBacklogDialogData {
  readonly projectId: string;
  /** Keys of the issues whose forecasts are in the plan already. */
  readonly planKeys: readonly string[];
  /** How many more tasks the plan can hold. */
  readonly free: number;
  readonly supportsSprints: boolean;
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

/** The wait when a 429 carries no `Retry-After`. */
const FALLBACK_RETRY_SECONDS = 60;

const OUTCOME_ICONS: Readonly<Record<BatchOutcome, string>> = {
  success: 'check_circle',
  refused: 'block',
  failed: 'error',
};

/**
 * Open issues of the tracker: choose up to 30, ask for their forecasts in one request, and see what
 * happened to each. Every forecast that was made (a refusal too: the plan then lists it as left out)
 * is added to the plan as soon as the answer arrives.
 */
@Component({
  selector: 'app-add-backlog-dialog',
  imports: [
    ConfidentToggleComponent,
    ErrorStateComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCheckbox,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatIcon,
    MatInput,
    MatLabel,
    MatProgressBar,
    RetryCountdownComponent,
    TranslocoPipe,
  ],
  providers: [BacklogStore],
  templateUrl: './add-backlog-dialog.component.html',
  styleUrl: './dialog-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddBacklogDialogComponent {
  private readonly dialogRef = inject<MatDialogRef<AddBacklogDialogComponent>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly editor = inject(SprintEditorStore);
  private readonly tasks = inject(SprintTasksStore);
  protected readonly data = inject<AddBacklogDialogData>(MAT_DIALOG_DATA);
  protected readonly store = inject(BacklogStore);

  protected readonly textMax = BACKLOG_TEXT_MAX;
  protected readonly confidentInTask = signal(false);
  private readonly planKeys = new Set(this.data.planKeys);

  protected readonly count = computed(() => this.store.selected().size);
  protected readonly limit: number;

  protected readonly rows = computed(() => {
    const selected = this.store.selected();
    return this.store.items().map((issue) => ({
      issue,
      inPlan: this.planKeys.has(issue.key),
      checked: selected.has(issue.key),
      estimate:
        issue.originalEstimateMinutes === null
          ? null
          : this.durations.format(
              issue.originalEstimateMinutes,
              this.data.unit,
              this.data.workdayMinutes,
            ),
    }));
  });

  /** One row per key of the batch, in the order sent. */
  protected readonly outcomes = computed(() => {
    const result = this.store.result();
    return result === null ? null : result.items.map((item) => this.outcomeRow(item, result));
  });
  protected readonly added = computed(
    () => this.outcomes()?.filter((row) => row.outcome !== 'failed').length ?? 0,
  );

  /** The wait of a 429, in seconds, while the batch was refused for it. */
  protected readonly retrySeconds = computed(() => {
    const error: AppError | null = this.store.submitError();
    return error !== null && isRateLimited(error)
      ? (error.retryAfterSeconds ?? FALLBACK_RETRY_SECONDS)
      : null;
  });
  protected readonly waitOver = signal(false);
  protected readonly submitProblem = computed(() => {
    const error = this.store.submitError();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  constructor() {
    this.store.start(this.data.projectId, this.data.free);
    this.limit = this.store.limit();
  }

  protected async submit(): Promise<void> {
    this.waitOver.set(false);
    // The forecasts are made on the server whether or not the dialog stays: do not let it close.
    this.dialogRef.disableClose = true;
    const result = await this.store.submit(this.confidentInTask());
    this.dialogRef.disableClose = false;
    if (result === null) {
      return;
    }
    const made = result.items.flatMap((item) =>
      item.forecastId === null ? [] : [{ id: item.forecastId, key: item.key }],
    );
    this.tasks.remember(
      made.map(({ id, key }) => [
        id,
        { title: result.issues.get(key)?.title ?? key, issueKey: key },
      ]),
    );
    this.editor.addTasks(made.map((item) => item.id));
  }

  protected close(): void {
    this.dialogRef.close();
  }

  private outcomeRow(item: BacklogBatchItem, result: BatchResult) {
    const outcome = batchOutcome(item);
    const issue: BacklogIssue | undefined = result.issues.get(item.key);
    let textKey = `sprints.backlog.outcome.${outcome}`;
    if (outcome === 'success' && item.reused) {
      textKey = 'sprints.backlog.outcome.reused';
    }
    return {
      key: item.key,
      title: issue?.title ?? '',
      outcome,
      icon: OUTCOME_ICONS[outcome],
      text:
        item.error === null ? this.transloco.translate(textKey) : this.itemErrorText(item.error),
    };
  }

  private itemErrorText(error: NonNullable<BacklogBatchItem['error']>): string {
    // The shared text of this code speaks about linking; here nothing is left to forecast.
    if (error.code === 'forecast.already_resolved') {
      return this.transloco.translate('sprints.backlog.alreadyDone');
    }
    const field = error.fieldErrors['externalKey']?.[0];
    if (field !== undefined) {
      return describeFieldError(this.transloco, field);
    }
    return describeError(this.transloco, new AppError({ status: 0, code: error.code })).text;
  }
}
