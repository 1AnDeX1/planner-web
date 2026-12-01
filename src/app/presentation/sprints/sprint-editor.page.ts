import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { map } from 'rxjs';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { SprintEditorStore } from '../../application/sprints/sprint-editor.store';
import { SprintTasksStore } from '../../application/sprints/sprint-tasks.store';
import { isRateLimited } from '../../domain/common/app-error';
import { formatDateTime } from '../../domain/common/date-format';
import { DurationUnit } from '../../domain/common/duration';
import { formatPercent } from '../../domain/common/percent';
import { freeSlots } from '../../domain/sprints/sprint-draft';
import { MAX_PLAN_TASKS } from '../../domain/sprints/sprint-plan';
import { PLAN_NOT_FOUND_MESSAGE_KEY } from '../errors/status-error.page';
import { DurationText } from '../shared/duration-text';
import { describeError, describeFieldError } from '../shared/error-message';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { RetryCountdownComponent } from '../shared/retry-countdown/retry-countdown.component';
import { HasUnsavedChanges } from '../shared/unsaved-changes.guard';
import { AddBacklogDialogComponent, AddBacklogDialogData } from './add-backlog-dialog.component';
import {
  AddForecastsDialogComponent,
  AddForecastsDialogData,
  AddForecastsDialogResult,
} from './add-forecasts-dialog.component';
import { AddTaskDialogComponent, AddTaskDialogData } from './add-task-dialog.component';
import { SprintExcludedComponent } from './sprint-excluded.component';
import { SprintParamsComponent } from './sprint-params.component';
import { SprintResultComponent } from './sprint-result.component';
import { Boundary, SprintTaskTableComponent, TaskRow } from './sprint-task-table.component';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';

const SNACKBAR_MS = 8000;
const DIALOG_WIDTH = '720px';
const FALLBACK_RETRY_SECONDS = 60;
const NOTHING = '—';

/**
 * `/sprints/new` and `/sprints/:id`: the editor of one plan. Every number is the server's: a change
 * of the capacity, the confidence, the tasks or their order asks for a preview, and nothing is
 * saved until the user says so.
 */
@Component({
  selector: 'app-sprint-editor-page',
  imports: [
    SkeletonComponent,
    ErrorStateComponent,
    MatButton,
    MatCard,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatProgressBar,
    MatProgressSpinner,
    PageHeaderComponent,
    RetryCountdownComponent,
    RouterLink,
    SprintExcludedComponent,
    SprintParamsComponent,
    SprintResultComponent,
    SprintTaskTableComponent,
    TranslocoPipe,
  ],
  templateUrl: './sprint-editor.page.html',
  styleUrl: './sprint-editor.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SprintEditorPage implements HasUnsavedChanges {
  protected readonly store = inject(SprintEditorStore);
  private readonly tasks = inject(SprintTasksStore);
  private readonly forecasts = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);

  private readonly addButton = viewChild('addButton', { read: ElementRef });

  private readonly planId = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))), {
    initialValue: this.route.snapshot.paramMap.get('id'),
  });
  /** The project the page was opened in. */
  private openedProjectId: string | null = null;
  /** The page is being left on purpose: there is nothing to ask about. */
  private leaving = false;

  protected readonly unit = this.forecasts.unit;
  protected readonly workday = this.forecasts.workday;
  protected readonly maxTasks = MAX_PLAN_TASKS;
  protected readonly projectName = computed(
    () => this.projects.activeMembership()?.projectName ?? null,
  );
  protected readonly names = this.tasks.info;
  protected readonly unnamed = this.transloco.translate('sprints.tasks.unnamed');

  protected readonly free = computed(() => freeSlots(this.store.draft().forecastIds));
  protected readonly backlogUnsupported = computed(() => {
    const projectId = this.projects.activeProjectId();
    return projectId !== null && this.tasks.backlogAccess(projectId)?.supportsBacklog === false;
  });

  /** The numbers can be shown: there is something to calculate and the server answered for it. */
  private readonly answered = computed(
    () => this.store.canCalculate() && this.store.previewError() === null,
  );

  protected readonly rows = computed<readonly TaskRow[]>(() => {
    const names = this.names();
    const unit = this.unit();
    const workday = this.workday().minutes;
    const answered = this.answered();
    const items = new Map(
      this.store.calculated()?.result.items.map((item) => [item.forecastId, item]) ?? [],
    );
    const text = (minutes: number): string => this.durations.format(minutes, unit, workday);
    return this.store.taskIds().map((id) => {
      const info = names.get(id);
      const base = { id, title: info?.title ?? null, issueKey: info?.issueKey ?? null };
      const item = items.get(id);
      if (item === undefined) {
        const empty = answered ? null : NOTHING;
        return {
          ...base,
          range: empty,
          p50: empty,
          estimate: empty,
          share: empty,
          pending: answered,
        };
      }
      return {
        ...base,
        range: this.transloco.translate('forecasts.list.range', {
          from: text(item.p15Minutes),
          to: text(item.p85Minutes),
        }),
        p50: text(item.p50Minutes),
        estimate: item.userEstimateMinutes === null ? null : text(item.userEstimateMinutes),
        share: formatPercent(item.varianceShare),
        pending: false,
      };
    });
  });

  protected readonly boundary = computed<Boundary | null>(() => {
    const calculated = this.store.calculated();
    return calculated === null
      ? null
      : { count: calculated.result.recommendedCount, current: this.store.current() };
  });

  protected readonly tasksError = computed(() => {
    const code = this.store.fieldErrors()['forecastIds']?.[0];
    if (code === undefined) {
      return null;
    }
    return code === 'required'
      ? this.transloco.translate('sprints.tasks.required')
      : describeFieldError(this.transloco, code);
  });

  protected readonly actionProblem = computed(() => {
    const error = this.store.actionError();
    if (error === null) {
      return null;
    }
    // The shared text of a conflict asks to reload the page, which has happened already.
    if (error.code === 'common.concurrency_conflict') {
      return this.transloco.translate(
        this.store.dirty() ? 'sprints.editor.conflictKept' : 'sprints.editor.conflictReloaded',
      );
    }
    return describeError(this.transloco, error).text;
  });

  protected readonly previewRetrySeconds = computed(() => {
    const error = this.store.previewError();
    return error !== null && isRateLimited(error)
      ? (error.retryAfterSeconds ?? FALLBACK_RETRY_SECONDS)
      : null;
  });

  protected readonly computedAt = computed(() => {
    const saved = this.store.saved();
    return saved === null ? null : formatDateTime(saved.computedAt);
  });

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      const planId = this.planId();
      untracked(() => this.open(projectId, planId));
    });

    // The titles of the tasks: the answers about a plan name only ids.
    effect(() => {
      const ids = this.store.draft().forecastIds;
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId !== null && ids.length > 0) {
          void this.tasks.ensure(projectId, ids);
        }
      });
    });

    effect(() => {
      const status = this.store.status();
      const error = untracked(() => this.store.loadError());
      if (status === 'not-found') {
        // The text does not say whether the plan is missing or someone else's.
        void this.router.navigateByUrl('/404', {
          replaceUrl: true,
          state: { messageKey: PLAN_NOT_FOUND_MESSAGE_KEY },
        });
      } else if (status === 'error' && error?.status === 403) {
        void this.router.navigateByUrl('/403', { replaceUrl: true });
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return !this.leaving && this.store.dirty();
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    const planId = this.planId();
    if (projectId !== null && planId !== null) {
      void this.store.open(projectId, planId);
    }
  }

  protected setUnit(unit: DurationUnit): void {
    this.forecasts.setUnit(unit);
  }

  protected async save(): Promise<void> {
    const wasNew = this.store.isNew();
    const outcome = await this.store.save();
    if (outcome === null || !outcome.ok) {
      return;
    }
    this.snackBar.open(
      this.transloco.translate('sprints.editor.savedMessage'),
      this.transloco.translate('common.close'),
      { duration: SNACKBAR_MS },
    );
    if (wasNew) {
      this.leaving = true;
      await this.router.navigate(['/sprints', outcome.value.id], { replaceUrl: true });
    }
  }

  protected addFromForecasts(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    const data: AddForecastsDialogData = {
      projectId,
      planIds: this.store.draft().forecastIds,
      free: this.free(),
      unit: this.unit(),
      workdayMinutes: this.workday().minutes,
    };
    const reference = this.dialog.open<
      AddForecastsDialogComponent,
      AddForecastsDialogData,
      AddForecastsDialogResult
    >(AddForecastsDialogComponent, this.dialogConfig(data));
    reference.afterClosed().subscribe((ids) => {
      if (ids !== undefined) {
        this.store.addTasks(ids);
      }
    });
    this.returnFocus(reference);
  }

  protected addFromBacklog(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    const names = this.names();
    const data: AddBacklogDialogData = {
      projectId,
      planKeys: this.store.draft().forecastIds.flatMap((id) => {
        const key = names.get(id)?.issueKey;
        return key ? [key] : [];
      }),
      free: this.free(),
      supportsSprints: this.tasks.backlogAccess(projectId)?.supportsSprints ?? true,
      unit: this.unit(),
      workdayMinutes: this.workday().minutes,
    };
    this.returnFocus(this.dialog.open(AddBacklogDialogComponent, this.dialogConfig(data)));
  }

  protected addByHand(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    const data: AddTaskDialogData = { projectId };
    this.returnFocus(this.dialog.open(AddTaskDialogComponent, this.dialogConfig(data)));
  }

  /** Dialogs see the stores of this feature through the page's injector. */
  private dialogConfig<D>(data: D) {
    return {
      data,
      width: DIALOG_WIDTH,
      maxWidth: '95vw',
      viewContainerRef: this.viewContainer,
      // The menu item that opened the dialog is gone: focus goes back to the "add" button.
      restoreFocus: false,
    };
  }

  private returnFocus(reference: MatDialogRef<unknown, unknown>): void {
    reference.afterClosed().subscribe(() => {
      (this.addButton()?.nativeElement as HTMLElement | undefined)?.focus();
    });
  }

  private open(projectId: string | null, planId: string | null): void {
    if (projectId === null) {
      return;
    }
    // A plan belongs to a project: choosing another one leaves the editor.
    if (this.openedProjectId !== null && this.openedProjectId !== projectId) {
      if (this.store.dirty()) {
        this.snackBar.open(
          this.transloco.translate('sprints.editor.discarded'),
          this.transloco.translate('common.close'),
          { duration: SNACKBAR_MS },
        );
      }
      this.leaving = true;
      this.dialog.closeAll();
      this.store.reset();
      void this.router.navigateByUrl('/sprints');
      return;
    }
    this.openedProjectId = projectId;
    void this.forecasts.prepareWorkday(projectId);
    void this.tasks.loadAccess(projectId);
    if (planId === null) {
      this.store.openNew(projectId);
    } else {
      void this.store.open(projectId, planId);
    }
  }
}
