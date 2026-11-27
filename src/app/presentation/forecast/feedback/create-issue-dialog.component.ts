import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastLinkStore } from '../../../application/feedback/forecast-link.store';
import { IssueCreationStore } from '../../../application/feedback/issue-creation.store';
import { ForecastInputOptionsStore } from '../../../application/forecasts/forecast-input-options.store';
import { isRateLimited } from '../../../domain/common/app-error';
import { DurationUnit } from '../../../domain/common/duration';
import {
  ISSUE_DESCRIPTION_MAX,
  ISSUE_SUMMARY_MAX,
  IssueDraft,
  canSendAgain,
  formatTrackerMessages,
  initialDraft,
  toIssueRequest,
} from '../../../domain/feedback/tracker-issue';
import { Forecast } from '../../../domain/forecasts/forecast';
import { DurationText } from '../../shared/duration-text';
import { describeError, describeFieldError } from '../../shared/error-message';
import { RetryCountdownComponent } from '../../shared/retry-countdown/retry-countdown.component';
import { describeCreationError } from './creation-failure-text';

export interface CreateIssueDialogData {
  readonly forecast: Forecast;
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

const SNACKBAR_MS = 8000;
/** The wait when a 429 carries no `Retry-After`. */
const FALLBACK_RETRY_SECONDS = 60;

/**
 * Creates an issue of the tracker from a forecast. The forecast is private and the issue is not, so
 * every private field that can be copied is a box that starts empty. The button is blocked while a
 * request runs, nothing is sent again by itself, and after an unclear outcome the user has to say
 * that they looked in the tracker.
 */
@Component({
  selector: 'app-create-issue-dialog',
  imports: [
    FormsModule,
    MatButton,
    MatCheckbox,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatHint,
    MatInput,
    MatLabel,
    MatOption,
    MatProgressBar,
    MatSelect,
    RetryCountdownComponent,
    TranslocoPipe,
  ],
  templateUrl: './create-issue-dialog.component.html',
  styleUrl: './create-issue-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateIssueDialogComponent {
  private readonly dialogRef = inject<MatDialogRef<CreateIssueDialogComponent>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly snackBar = inject(MatSnackBar);
  private readonly creation = inject(IssueCreationStore);
  private readonly links = inject(ForecastLinkStore);
  private readonly inputOptions = inject(ForecastInputOptionsStore);
  protected readonly data = inject<CreateIssueDialogData>(MAT_DIALOG_DATA);

  private readonly forecast = this.data.forecast;
  protected readonly summaryMax = ISSUE_SUMMARY_MAX;
  protected readonly descriptionMax = ISSUE_DESCRIPTION_MAX;
  protected readonly components = this.forecast.input.components;
  protected readonly labels = this.forecast.input.labels;

  protected readonly draft = signal<IssueDraft>(initialDraft(this.forecast));
  /** "I looked in the tracker and the issue is not there", asked after an unclear outcome. */
  protected readonly checked = signal(false);
  /** True once the countdown of a 429 has run out. */
  private readonly waitOver = signal(false);

  /** An unclear outcome from an earlier opening of the dialog, which this one has to answer for. */
  private readonly uncertainBefore =
    this.creation.state(this.forecast.id).failure?.kind === 'unknown';

  private readonly state = computed(() => this.creation.state(this.forecast.id));
  protected readonly busy = computed(() => this.state().busy);
  protected readonly linking = this.links.busy;
  protected readonly failure = computed(() => this.state().failure);

  protected readonly estimate = computed(() => {
    const minutes = this.forecast.input.userEstimateMinutes;
    return minutes === null
      ? null
      : this.durations.format(minutes, this.data.unit, this.data.workdayMinutes);
  });

  /** The tracker's own list, once it has refused a type: kept for the rest of the dialog. */
  private readonly trackerTypes = signal<readonly string[] | null>(null);

  /** The tracker's own list once it refused a type; otherwise the types of the project's history. */
  protected readonly types = computed<readonly string[]>(() => {
    const available = this.trackerTypes();
    if (available !== null) {
      return available;
    }
    const names = (this.inputOptions.options()?.types ?? []).map((type) => type.name);
    const own = this.forecast.input.issueType;
    return own === null || names.includes(own) ? names : [own, ...names];
  });

  protected readonly problem = computed(() => {
    const failure = this.failure();
    return failure === null
      ? null
      : describeCreationError(this.transloco, failure.error, failure.kind === 'unknown');
  });

  protected readonly trackerMessages = computed(() =>
    formatTrackerMessages(this.failure()?.error.extras.trackerMessages),
  );

  protected readonly createdKey = computed(() => this.failure()?.error.extras.issueKey ?? null);

  protected readonly linkProblem = computed(() => {
    const error = this.links.error();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  protected readonly fieldProblems = computed(() => {
    const errors = this.failure()?.error.fieldErrors ?? {};
    const text = (field: string): string | null => {
      const code = errors[field]?.[0];
      return code === undefined ? null : describeFieldError(this.transloco, code);
    };
    return {
      summary: text('summary'),
      description: text('description'),
      issueTypeName: text('issueTypeName'),
    };
  });

  protected readonly rateWait = computed(() => {
    const error = this.failure()?.error;
    return error !== undefined && isRateLimited(error)
      ? Math.max(1, error.retryAfterSeconds ?? FALLBACK_RETRY_SECONDS)
      : null;
  });

  /** After an unclear outcome of an earlier try the user confirms that they checked. */
  protected readonly needsCheck = computed(
    () => this.uncertainBefore && this.failure()?.kind === 'unknown',
  );

  /** The button disappears once asking again from this dialog cannot be right. */
  protected readonly canOffer = computed(() => {
    const failure = this.failure();
    return failure === null || canSendAgain(failure.kind) || this.needsCheck();
  });

  protected readonly canSubmit = computed(() => {
    const draft = this.draft();
    return (
      !this.busy() &&
      this.canOffer() &&
      draft.summary.trim() !== '' &&
      // A list of types that the tracker gave back requires a choice from it.
      (this.trackerTypes() === null || this.types().includes(draft.issueTypeName)) &&
      (!this.needsCheck() || this.checked()) &&
      (this.rateWait() === null || this.waitOver())
    );
  });

  constructor() {
    void this.inputOptions.load(this.forecast.projectId);

    // Closing would not stop a request that is on its way: the dialog stays until it is answered.
    effect(() => {
      this.dialogRef.disableClose = this.busy();
    });

    // A refused type: keep the same type in the tracker's spelling, or ask to choose.
    effect(() => {
      const available = this.failure()?.error.extras.availableIssueTypes;
      if (available === undefined) {
        return;
      }
      untracked(() => {
        this.trackerTypes.set(available);
        const wanted = this.draft().issueTypeName.toLowerCase();
        this.change({
          issueTypeName: available.find((name) => name.toLowerCase() === wanted) ?? '',
        });
      });
    });
  }

  protected change(part: Partial<IssueDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...part }));
  }

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    this.waitOver.set(false);
    this.checked.set(false);
    const request = toIssueRequest(this.forecast, this.draft());
    await this.creation.create(this.forecast.projectId, this.forecast.id, request);
    const created = this.creation.state(this.forecast.id).created;
    if (created !== null) {
      this.snackBar.open(
        this.transloco.translate('trackerIssue.created', { key: created.key }),
        this.transloco.translate('common.close'),
        { duration: SNACKBAR_MS },
      );
      this.dialogRef.close();
    }
  }

  protected waited(): void {
    this.waitOver.set(true);
  }

  protected async linkCreated(): Promise<void> {
    const key = this.createdKey();
    if (key !== null && (await this.links.link(this.forecast.projectId, this.forecast.id, key))) {
      this.dialogRef.close();
    }
  }

  protected async refresh(): Promise<void> {
    await this.creation.refresh(this.forecast.projectId, this.forecast.id);
    this.dialogRef.close();
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
