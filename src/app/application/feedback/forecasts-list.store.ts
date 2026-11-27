import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { ForecastAccuracy } from '../../domain/feedback/accuracy';
import { ForecastListItem } from '../../domain/feedback/forecast-list-item';
import {
  DEFAULT_LIST_SORT,
  ListQuery,
  ListSort,
  NO_LIST_QUERY,
  selectRows,
  sortRows,
} from '../../domain/feedback/list-view';
import { updateSeenResults } from '../../domain/feedback/seen-results';
import { LoadStatus } from '../common/load-status';
import { ForecastsPort } from '../forecasts/forecasts.port';
import { AccuracyPort } from './accuracy.port';
import { SeenResultsStoragePort } from './seen-results-storage.port';

/** The contract allows 100 rows a page; the list is fetched page after page. */
export const LIST_PAGE_SIZE = 100;
/** The most rows kept; a longer list is cut and the page says so. */
export const LIST_MAX_ROWS = 1000;
/** Rows on one page of the table, and what the user can choose instead. */
export const TABLE_PAGE_SIZES: readonly number[] = [10, 25, 50, 100];
const DEFAULT_TABLE_PAGE_SIZE = 25;

/** The numbers above the list that are not the list's own: the API's accuracy of the user. */
export type ListSummary =
  | { readonly status: 'loading' }
  /** The request failed: the page shows only the total. */
  | { readonly status: 'unavailable' }
  | {
      readonly status: 'ready';
      readonly forecasts: ForecastAccuracy;
      readonly minSamples: number;
    };

/**
 * "My forecasts" of one project. The server cannot filter, so the whole list is fetched (page by
 * page, one request at a time, at most `LIST_MAX_ROWS` rows); search, filters, order and pages only
 * pick rows of it. The summary figures come from the API (`totalCount` and `GET /me/accuracy`).
 * Provided per page: leaving the page stops the fetching, and the answer to a request that a newer
 * one (another project, "try again") has replaced is ignored.
 */
@Injectable()
export class ForecastsListStore {
  private readonly port = inject(ForecastsPort);
  private readonly accuracy = inject(AccuracyPort);
  private readonly seenStorage = inject(SeenResultsStoragePort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly itemsState = signal<readonly ForecastListItem[]>([]);
  private readonly totalState = signal(0);
  private readonly queryState = signal<ListQuery>(NO_LIST_QUERY);
  private readonly sortState = signal<ListSort>(DEFAULT_LIST_SORT);
  private readonly pageIndexState = signal(0);
  private readonly pageSizeState = signal(DEFAULT_TABLE_PAGE_SIZE);
  private readonly summaryState = signal<ListSummary>({ status: 'loading' });
  private readonly freshState = signal<ReadonlySet<string>>(new Set());

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly query = this.queryState.asReadonly();
  readonly sort = this.sortState.asReadonly();
  readonly pageIndex = this.pageIndexState.asReadonly();
  readonly pageSize = this.pageSizeState.asReadonly();
  readonly summary = this.summaryState.asReadonly();
  /** Forecasts whose actual time appeared since the list was last looked at. */
  readonly fresh = this.freshState.asReadonly();
  /** Every row fetched, before search and filters. */
  readonly items = this.itemsState.asReadonly();
  /** How many forecasts the server has; larger than `items().length` when the list was cut. */
  readonly total = this.totalState.asReadonly();

  /** The rows search and filters let through, in the chosen order. */
  readonly matching = computed(() =>
    sortRows(selectRows(this.itemsState(), this.queryState()), this.sortState()),
  );
  /** The page of `matching` that is shown. */
  readonly rows = computed(() => {
    const start = this.pageIndexState() * this.pageSizeState();
    return this.matching().slice(start, start + this.pageSizeState());
  });
  readonly truncated = computed(() => this.totalState() > this.itemsState().length);
  /** The project has no forecasts at all (not just none that match). */
  readonly isEmpty = computed(
    () => this.statusState() === 'ready' && this.itemsState().length === 0,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
    });
  }

  /** A change of what is looked for starts again from the first page. */
  setQuery(part: Partial<ListQuery>): void {
    this.queryState.update((query) => ({ ...query, ...part }));
    this.pageIndexState.set(0);
  }

  resetQuery(): void {
    this.queryState.set(NO_LIST_QUERY);
    this.pageIndexState.set(0);
  }

  setSort(sort: ListSort): void {
    this.sortState.set(sort);
    this.pageIndexState.set(0);
  }

  setPage(pageIndex: number, pageSize: number): void {
    this.pageIndexState.set(pageIndex);
    this.pageSizeState.set(pageSize);
  }

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    // Search and period belong to the project they were typed for.
    if (this.projectId !== projectId) {
      this.projectId = projectId;
      this.resetQuery();
    }
    this.statusState.set('loading');
    this.errorState.set(null);
    this.clearData();
    void this.loadSummary(projectId, requestId);
    const collected: ForecastListItem[] = [];
    try {
      let total = 0;
      for (let page = 1; ; page++) {
        const answer = await this.port.list(projectId, page, LIST_PAGE_SIZE);
        if (requestId !== this.requestCounter) {
          return;
        }
        total = answer.totalCount;
        collected.push(...answer.items);
        const wanted = Math.min(total, LIST_MAX_ROWS);
        if (answer.items.length === 0 || collected.length >= wanted) {
          break;
        }
      }
      const items = collected.slice(0, LIST_MAX_ROWS);
      const update = updateSeenResults(items, this.seenStorage.read(projectId));
      this.seenStorage.write(projectId, update.seen);
      this.freshState.set(update.fresh);
      this.itemsState.set(items);
      this.totalState.set(total);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** Forgets everything and ignores answers that are still on their way. */
  reset(): void {
    this.requestCounter++;
    this.projectId = null;
    this.statusState.set('idle');
    this.errorState.set(null);
    this.resetQuery();
    this.clearData();
  }

  private clearData(): void {
    this.itemsState.set([]);
    this.totalState.set(0);
    this.pageIndexState.set(0);
    this.summaryState.set({ status: 'loading' });
    this.freshState.set(new Set());
  }

  /** The list is useful without these figures, so a failure here is not an error of the page. */
  private async loadSummary(projectId: string, requestId: number): Promise<void> {
    let summary: ListSummary;
    try {
      const profile = await this.accuracy.getMine(projectId);
      summary = { status: 'ready', forecasts: profile.forecasts, minSamples: profile.minSamples };
    } catch {
      summary = { status: 'unavailable' };
    }
    if (requestId === this.requestCounter) {
      this.summaryState.set(summary);
    }
  }
}
