import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { MatPaginator, MatPaginatorIntl, PageEvent } from '@angular/material/paginator';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import {
  PLANS_PAGE_SIZE,
  SprintPlansListStore,
} from '../../application/sprints/sprint-plans-list.store';
import { formatDate } from '../../domain/common/date-format';
import { DurationUnit } from '../../domain/common/duration';
import { formatAboutPercent } from '../../domain/common/percent';
import { TranslatedPaginatorIntl } from '../my-forecasts/paginator-intl';
import { ConfirmDialog } from '../shared/confirm-dialog/confirm-dialog.component';
import { DurationText } from '../shared/duration-text';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { ErrorNotifier } from '../shared/error-notifier';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';

/** `/sprints`: the user's own sprint plans in the active project. */
@Component({
  selector: 'app-sprint-list-page',
  imports: [
    SkeletonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatIcon,
    MatIconButton,
    MatPaginator,
    PageHeaderComponent,
    RouterLink,
    TranslocoPipe,
  ],
  providers: [
    SprintPlansListStore,
    { provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl },
  ],
  templateUrl: './sprint-list.page.html',
  styleUrl: './sprint-list.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SprintListPage {
  protected readonly store = inject(SprintPlansListStore);
  private readonly forecasts = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);
  private readonly confirmDialog = inject(ConfirmDialog);
  private readonly errors = inject(ErrorNotifier);

  protected readonly pageSize = PLANS_PAGE_SIZE;
  protected readonly unit = this.forecasts.unit;
  protected readonly projectName = computed(
    () => this.projects.activeMembership()?.projectName ?? null,
  );

  protected readonly rows = computed(() => {
    const unit = this.unit();
    const workday = this.forecasts.workday().minutes;
    return (this.store.page()?.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      date: formatDate(item.updatedAt),
      count: item.itemCount,
      capacity: this.durations.format(item.capacityMinutes, unit, workday),
      fit: formatAboutPercent(item.pFit),
      stale: item.isStale,
    }));
  });

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId !== null) {
          void this.store.load(projectId);
          void this.forecasts.prepareWorkday(projectId);
        }
      });
    });
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId, this.store.page()?.page ?? 1);
    }
  }

  protected setPage(event: PageEvent): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId, event.pageIndex + 1);
    }
  }

  protected setUnit(unit: DurationUnit): void {
    this.forecasts.setUnit(unit);
  }

  protected openLabel(name: string): string {
    return this.transloco.translate('sprints.list.openOf', { name });
  }

  protected async remove(id: string, name: string): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      titleKey: 'sprints.list.delete.title',
      messageKey: 'sprints.list.delete.message',
      confirmKey: 'sprints.list.delete.confirm',
      params: { name },
    });
    if (!confirmed) {
      return;
    }
    const outcome = await this.store.delete(id);
    if (!outcome.ok) {
      this.errors.notify(outcome.error);
    }
  }
}
