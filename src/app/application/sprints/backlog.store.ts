import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  BACKLOG_BATCH_MAX,
  BACKLOG_MAX_OFFSET,
  BACKLOG_PAGE_SIZE,
  BACKLOG_TEXT_MAX,
  BacklogBatchItem,
  BacklogIssue,
  BacklogScope,
} from '../../domain/sprints/backlog';
import { LoadStatus } from '../common/load-status';
import { BacklogPort } from './backlog.port';

/** Longer than a usual search pause: the server limits these requests together with forecasts. */
export const BACKLOG_DEBOUNCE_MS = 600;

export interface BatchResult {
  readonly items: readonly BacklogBatchItem[];
  /** The issues that were asked for, by key, for their titles. */
  readonly issues: ReadonlyMap<string, BacklogIssue>;
}

/**
 * The state of the "from the backlog" dialog (provided per dialog): the open issues of one scope and
 * search, the chosen ones (kept across searches, at most `limit`), and the batch that makes their
 * forecasts. Nothing is sent again by itself.
 */
@Injectable()
export class BacklogStore {
  private readonly port = inject(BacklogPort);
  private requestCounter = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private projectId: string | null = null;
  private limitValue = BACKLOG_BATCH_MAX;
  private nextOffset = 0;

  private readonly scopeState = signal<BacklogScope>('backlog');
  private readonly textState = signal('');
  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly itemsState = signal<readonly BacklogIssue[]>([]);
  private readonly hasMoreState = signal(false);
  private readonly loadingMoreState = signal(false);
  private readonly selectedState = signal<ReadonlyMap<string, BacklogIssue>>(new Map());
  private readonly submittingState = signal(false);
  private readonly submitErrorState = signal<AppError | null>(null);
  private readonly resultState = signal<BatchResult | null>(null);

  readonly scope = this.scopeState.asReadonly();
  readonly text = this.textState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly items = this.itemsState.asReadonly();
  readonly loadingMore = this.loadingMoreState.asReadonly();
  /** The chosen issues by key, in the order they were chosen. */
  readonly selected = this.selectedState.asReadonly();
  readonly submitting = this.submittingState.asReadonly();
  readonly submitError = this.submitErrorState.asReadonly();
  readonly result = this.resultState.asReadonly();

  readonly canLoadMore = computed(() => this.hasMoreState());

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
      this.clearTimer();
    });
  }

  /** `limit`: how many issues may be chosen (the batch and the free places of the plan). */
  start(projectId: string, limit: number): void {
    this.projectId = projectId;
    this.limitValue = Math.max(0, Math.min(limit, BACKLOG_BATCH_MAX));
    void this.load();
  }

  limit(): number {
    return this.limitValue;
  }

  setScope(scope: BacklogScope): void {
    if (scope !== this.scopeState()) {
      this.scopeState.set(scope);
      void this.load();
    }
  }

  /** Searches after typing pauses. */
  setText(text: string): void {
    const value = text.slice(0, BACKLOG_TEXT_MAX);
    if (value === this.textState()) {
      return;
    }
    this.textState.set(value);
    this.clearTimer();
    this.requestCounter++;
    this.statusState.set('loading');
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.load();
    }, BACKLOG_DEBOUNCE_MS);
  }

  reload(): void {
    void this.load();
  }

  async loadMore(): Promise<void> {
    const projectId = this.projectId;
    if (projectId === null || !this.hasMoreState() || this.loadingMoreState()) {
      return;
    }
    const requestId = this.requestCounter;
    this.loadingMoreState.set(true);
    this.errorState.set(null);
    try {
      const page = await this.port.list(projectId, {
        scope: this.scopeState(),
        text: this.textState().trim(),
        offset: this.nextOffset,
      });
      if (requestId !== this.requestCounter) {
        return;
      }
      const known = new Set(this.itemsState().map((item) => item.key));
      this.itemsState.update((items) => [
        ...items,
        ...page.items.filter((item) => !known.has(item.key)),
      ]);
      this.advance(page.offset, page.items.length, page.hasMore);
    } catch (error) {
      if (requestId === this.requestCounter) {
        this.errorState.set(asAppError(error));
      }
    } finally {
      this.loadingMoreState.set(false);
    }
  }

  /** Chooses or un-chooses an issue; a choice beyond the limit is ignored. */
  toggle(issue: BacklogIssue): void {
    this.selectedState.update((map) => {
      const next = new Map(map);
      if (!next.delete(issue.key) && next.size < this.limitValue) {
        next.set(issue.key, issue);
      }
      return next;
    });
  }

  /** Makes the forecasts of the chosen issues. Returns the result, or `null` when it failed. */
  async submit(confidentInTask: boolean): Promise<BatchResult | null> {
    const projectId = this.projectId;
    const issues = this.selectedState();
    if (projectId === null || issues.size === 0 || this.submittingState()) {
      return null;
    }
    this.submittingState.set(true);
    this.submitErrorState.set(null);
    try {
      const items = await this.port.createForecasts(projectId, [...issues.keys()], confidentInTask);
      const result: BatchResult = { items, issues };
      this.resultState.set(result);
      return result;
    } catch (error) {
      this.submitErrorState.set(asAppError(error));
      return null;
    } finally {
      this.submittingState.set(false);
    }
  }

  private async load(): Promise<void> {
    const projectId = this.projectId;
    if (projectId === null) {
      return;
    }
    this.clearTimer();
    const requestId = ++this.requestCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.itemsState.set([]);
    this.hasMoreState.set(false);
    try {
      const page = await this.port.list(projectId, {
        scope: this.scopeState(),
        text: this.textState().trim(),
        offset: 0,
      });
      if (requestId !== this.requestCounter) {
        return;
      }
      this.itemsState.set(page.items);
      this.advance(page.offset, page.items.length, page.hasMore);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  private advance(offset: number, count: number, hasMore: boolean): void {
    this.nextOffset = offset + (count > 0 ? count : BACKLOG_PAGE_SIZE);
    this.hasMoreState.set(hasMore && this.nextOffset <= BACKLOG_MAX_OFFSET);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
