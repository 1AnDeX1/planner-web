import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastsListStore } from '../../application/feedback/forecasts-list.store';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { formatDate } from '../../domain/common/date-format';
import { DurationUnit } from '../../domain/common/duration';
import { ListFilter, LIST_FILTERS } from '../../domain/feedback/forecast-list-item';
import { ResultKind, resultKindOf } from '../../domain/feedback/outcome';
import { DurationText } from '../shared/duration-text';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { OutcomeChipComponent } from '../shared/outcome-chip/outcome-chip.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';

interface Row {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly issueKey: string | null;
  readonly range: string | null;
  readonly estimate: string | null;
  readonly kind: ResultKind;
}

/**
 * "My forecasts": the user's own forecasts in the active project, with the issue each is linked to
 * and how it turned out. The whole list is fetched (the server cannot filter) and the filter only
 * picks rows of it. Everything shown is what the API returned.
 */
@Component({
  selector: 'app-my-forecasts-page',
  imports: [
    EmptyStateComponent,
    ErrorStateComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatProgressSpinner,
    OutcomeChipComponent,
    PageHeaderComponent,
    RouterLink,
    TranslocoPipe,
  ],
  providers: [ForecastsListStore],
  templateUrl: './my-forecasts.page.html',
  styleUrl: './my-forecasts.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyForecastsPage {
  protected readonly store = inject(ForecastsListStore);
  private readonly forecasts = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);

  protected readonly filters = LIST_FILTERS;
  protected readonly unit = this.forecasts.unit;
  private readonly workday = this.forecasts.workday;
  protected readonly projectName = computed(
    () => this.projects.activeMembership()?.projectName ?? null,
  );

  protected readonly rows = computed<readonly Row[]>(() => {
    const unit = this.unit();
    const workday = this.workday().minutes;
    const text = (minutes: number): string => this.durations.format(minutes, unit, workday);
    return this.store.rows().map((item) => ({
      id: item.id,
      title: item.title,
      date: formatDate(item.createdAt),
      issueKey: item.link?.issueKey ?? null,
      range:
        item.range === null
          ? null
          : this.transloco.translate('forecasts.list.range', {
              from: text(item.range.p15Minutes),
              to: text(item.range.p85Minutes),
            }),
      estimate: item.userEstimateMinutes === null ? null : text(item.userEstimateMinutes),
      kind: resultKindOf(item.status, item.link, item.range),
    }));
  });

  constructor() {
    // One load per active project; the store ignores the answer of the one that was left.
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId === null) {
          this.store.reset();
          return;
        }
        void this.store.load(projectId);
        void this.forecasts.prepareWorkday(projectId);
      });
    });
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId);
    }
  }

  protected setFilter(filter: ListFilter): void {
    this.store.setFilter(filter);
  }

  protected setUnit(unit: DurationUnit): void {
    this.forecasts.setUnit(unit);
  }

  /** A click on the row (outside its link) opens the forecast, like the link does. */
  protected open(id: string, event: Event): void {
    if ((event.target as HTMLElement).closest('a') === null) {
      void this.router.navigate(['/forecasts', id]);
    }
  }
}
