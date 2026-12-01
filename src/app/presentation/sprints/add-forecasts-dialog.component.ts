import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SprintTasksStore } from '../../application/sprints/sprint-tasks.store';
import { formatDate } from '../../domain/common/date-format';
import { DurationUnit } from '../../domain/common/duration';
import { NO_LIST_QUERY, selectRows } from '../../domain/feedback/list-view';
import { DurationText } from '../shared/duration-text';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';

export interface AddForecastsDialogData {
  readonly projectId: string;
  /** Forecasts that are in the plan already: they are not offered. */
  readonly planIds: readonly string[];
  /** How many more tasks the plan can hold. */
  readonly free: number;
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

/** The result is the chosen forecasts, in the order chosen; nothing when the dialog was closed. */
export type AddForecastsDialogResult = readonly string[] | undefined;

/** Picks some of the user's own forecasts for a plan. A refusal is shown but cannot be chosen. */
@Component({
  selector: 'app-add-forecasts-dialog',
  imports: [
    ErrorStateComponent,
    MatButton,
    MatCheckbox,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatLabel,
    MatProgressBar,
    TranslocoPipe,
  ],
  templateUrl: './add-forecasts-dialog.component.html',
  styleUrl: './dialog-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddForecastsDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<AddForecastsDialogComponent, AddForecastsDialogResult>>(MatDialogRef);
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);
  protected readonly data = inject<AddForecastsDialogData>(MAT_DIALOG_DATA);
  protected readonly tasks = inject(SprintTasksStore);

  protected readonly search = signal('');
  private readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly count = computed(() => this.chosen().size);
  protected readonly full = computed(() => this.count() >= this.data.free);

  protected readonly rows = computed(() => {
    const inPlan = new Set(this.data.planIds);
    const offered = this.tasks.forecasts().filter((item) => !inPlan.has(item.id));
    const chosen = this.chosen();
    return selectRows(offered, { ...NO_LIST_QUERY, search: this.search() }).map((item) => ({
      id: item.id,
      title: item.title,
      issueKey: item.link?.issueKey ?? null,
      refused: item.status === 'abstained',
      checked: chosen.has(item.id),
      date: formatDate(item.createdAt),
      range:
        item.range === null
          ? null
          : this.transloco.translate('forecasts.list.range', {
              from: this.text(item.range.p15Minutes),
              to: this.text(item.range.p85Minutes),
            }),
    }));
  });

  constructor() {
    this.reload();
  }

  protected reload(): void {
    void this.tasks.load(this.data.projectId);
  }

  protected toggle(id: string, checked: boolean): void {
    this.chosen.update((set) => {
      const next = new Set(set);
      if (checked && next.size < this.data.free) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected add(): void {
    if (this.count() > 0) {
      this.dialogRef.close([...this.chosen()]);
    }
  }

  private text(minutes: number): string {
    return this.durations.format(minutes, this.data.unit, this.data.workdayMinutes);
  }
}
