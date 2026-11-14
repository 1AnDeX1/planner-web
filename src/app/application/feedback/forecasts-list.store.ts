import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  ForecastListItem,
  ListFilter,
  applyListFilter,
} from '../../domain/feedback/forecast-list-item';
import { LoadStatus } from '../common/load-status';
import { ForecastsPort } from '../forecasts/forecasts.port';

/** The contract allows 100 rows a page; the list is fetched page after page. */
export const LIST_PAGE_SIZE = 100;
/** The most rows kept; a longer list is cut and the page says so. */
export const LIST_MAX_ROWS = 1000;

/**
 * "My forecasts" of one project. The server cannot filter, so the whole list is fetched (page by
 * page, one request at a time, at most `LIST_MAX_ROWS` rows) and the filter only picks rows of it.
 * Provided per page: leaving the page stops the fetching, and the answer to a request that a newer
 * one (another project, "try again") has replaced is ignored.
 */
@Injectable()
export class ForecastsListStore {
  private readonly port = inject(ForecastsPort);
  private requestCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly itemsState = signal<readonly ForecastListItem[]>([]);
  private readonly totalState = signal(0);
  private readonly filterState = signal<ListFilter>('all');

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly filter = this.filterState.asReadonly();
  /** Every row fetched, before the filter. */
  readonly items = this.itemsState.asReadonly();
  /** How many forecasts the server has; larger than `items().length` when the list was cut. */
  readonly total = this.totalState.asReadonly();

  /** The rows the filter lets through. */
  readonly rows = computed(() => applyListFilter(this.itemsState(), this.filterState()));
  readonly truncated = computed(() => this.totalState() > this.itemsState().length);
  /** The project has no forecasts at all (not just none that match the filter). */
  readonly isEmpty = computed(
    () => this.statusState() === 'ready' && this.itemsState().length === 0,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
    });
  }

  setFilter(filter: ListFilter): void {
    this.filterState.set(filter);
  }

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.itemsState.set([]);
    this.totalState.set(0);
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
      this.itemsState.set(collected.slice(0, LIST_MAX_ROWS));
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
    this.statusState.set('idle');
    this.errorState.set(null);
    this.itemsState.set([]);
    this.totalState.set(0);
  }
}
