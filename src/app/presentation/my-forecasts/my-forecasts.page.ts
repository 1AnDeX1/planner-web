import { KeepUnitsPipe } from '../shared/keep-units.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatPaginator, MatPaginatorIntl, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSort, MatSortHeader, Sort } from '@angular/material/sort';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastExportStore } from '../../application/feedback/forecast-export.store';
import {
  ForecastsListStore,
  TABLE_PAGE_SIZES,
} from '../../application/feedback/forecasts-list.store';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { formatDate } from '../../domain/common/date-format';
import { DurationUnit } from '../../domain/common/duration';
import { formatPercent } from '../../domain/common/percent';
import { exportQuery } from '../../domain/feedback/csv-export';
import { ListFilter, LIST_FILTERS } from '../../domain/feedback/forecast-list-item';
import { SortColumn } from '../../domain/feedback/list-view';
import { ResultKind, resultKindOf } from '../../domain/feedback/outcome';
import { DurationText } from '../shared/duration-text';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { describeError, describeFieldError } from '../shared/error-message';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { OutcomeChipComponent } from '../shared/outcome-chip/outcome-chip.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { saveFile } from '../shared/save-file';
import { TranslatedPaginatorIntl } from './paginator-intl';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';

interface Row {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly issueKey: string | null;
  /** The forecast has a range and no issue yet: it can be dealt with from here. */
  readonly canLink: boolean;
  readonly range: string | null;
  readonly estimate: string | null;
  readonly kind: ResultKind;
  /** The actual time appeared since the list was last looked at. */
  readonly fresh: boolean;
}

const SORT_COLUMNS: readonly SortColumn[] = ['date', 'range', 'result'];

/**
 * "My forecasts": the user's own forecasts in the active project, with the issue each is linked to
 * and how it turned out. The whole list is fetched (the server cannot filter) and search, filters,
 * order and pages only pick rows of it. Every figure shown is what the API returned.
 */
@Component({
  selector: 'app-my-forecasts-page',
  imports: [
    KeepUnitsPipe,
    SkeletonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatFormField,
    MatIcon,
    MatInput,
    MatLabel,
    MatPaginator,
    MatProgressSpinner,
    MatSort,
    MatSortHeader,
    OutcomeChipComponent,
    PageHeaderComponent,
    RouterLink,
    TranslocoPipe,
  ],
  providers: [
    ForecastsListStore,
    ForecastExportStore,
    { provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl },
  ],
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
  protected readonly pageSizes = TABLE_PAGE_SIZES;
  protected readonly csv = inject(ForecastExportStore);
  private readonly document = inject(DOCUMENT);
  /** The error of the export by its code, with what the server said about a field. */
  protected readonly exportProblem = computed(() => {
    const error = this.csv.error();
    if (error === null) {
      return null;
    }
    const fields = Object.values(error.fieldErrors)
      .flat()
      .map((code) => describeFieldError(this.transloco, code));
    return [describeError(this.transloco, error).text, ...fields].join(' ');
  });
  protected readonly unit = this.forecasts.unit;
  private readonly workday = this.forecasts.workday;
  protected readonly projectName = computed(
    () => this.projects.activeMembership()?.projectName ?? null,
  );

  /** The accuracy figures, as the API gave them; without enough samples there are none. */
  protected readonly figures = computed(() => {
    const summary = this.store.summary();
    if (summary.status !== 'ready') {
      return null;
    }
    const { status, count, withinRangeShare, nominalCoverage } = summary.forecasts;
    if (
      status !== 'ok' ||
      count === null ||
      withinRangeShare === null ||
      count < summary.minSamples
    ) {
      return { enough: false as const };
    }
    return {
      enough: true as const,
      count,
      within: formatPercent(withinRangeShare),
      nominal: formatPercent(nominalCoverage),
    };
  });

  protected readonly rows = computed<readonly Row[]>(() => {
    const unit = this.unit();
    const workday = this.workday().minutes;
    const fresh = this.store.fresh();
    const text = (minutes: number): string => this.durations.format(minutes, unit, workday);
    return this.store.rows().map((item) => ({
      id: item.id,
      title: item.title,
      date: formatDate(item.createdAt),
      issueKey: item.link?.issueKey ?? null,
      canLink: item.link === null && item.status === 'ok',
      range:
        item.range === null
          ? null
          : this.transloco.translate('forecasts.list.range', {
              from: text(item.range.p15Minutes),
              to: text(item.range.p85Minutes),
            }),
      estimate: item.userEstimateMinutes === null ? null : text(item.userEstimateMinutes),
      kind: resultKindOf(item.status, item.link, item.range),
      fresh: fresh.has(item.id),
    }));
  });

  constructor() {
    // One load per active project; the store ignores the answer of the one that was left.
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        // A file asked for in another project is no longer wanted.
        this.csv.reset();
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

  /** The server makes the file from the view, search and period of the page. */
  protected async exportCsv(): Promise<void> {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    const file = await this.csv.export(projectId, exportQuery(this.store.query()));
    if (file !== null) {
      saveFile(this.document, file);
    }
  }

  protected setFilter(filter: ListFilter): void {
    this.store.setQuery({ filter });
  }

  protected setSort(sort: Sort): void {
    const column = SORT_COLUMNS.find((item) => item === sort.active);
    if (column !== undefined && sort.direction !== '') {
      this.store.setSort({ column, direction: sort.direction });
    }
  }

  protected setPage(event: PageEvent): void {
    this.store.setPage(event.pageIndex, event.pageSize);
  }

  protected setUnit(unit: DurationUnit): void {
    this.forecasts.setUnit(unit);
  }

  /** A click on the row (outside its links) opens the forecast, like the link does. */
  protected open(id: string, event: Event): void {
    if ((event.target as HTMLElement).closest('a') === null) {
      void this.router.navigate(['/forecasts', id]);
    }
  }
}
