import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { IssueSearchItem } from '../../domain/forecasts/issue';
import { IssuesPort } from './issues.port';

/** The contract: `q` is 2 to 100 characters, `limit` 1 to 20 (10 by default). */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_LIMIT = 10;
export const SEARCH_DEBOUNCE_MS = 300;

export type IssueSearchStatus = 'idle' | 'searching' | 'ready' | 'error';

/** The search of the "add an analog" dialog (provided per dialog). */
@Injectable()
export class IssueSearchStore {
  private readonly port = inject(IssuesPort);
  private requestCounter = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly statusState = signal<IssueSearchStatus>('idle');
  private readonly resultsState = signal<readonly IssueSearchItem[]>([]);
  private readonly errorState = signal<AppError | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly results = this.resultsState.asReadonly();
  readonly error = this.errorState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
      this.clearTimer();
    });
  }

  /**
   * Looks for `text` after typing pauses. Fewer than two characters search nothing and clear the
   * results; an answer to an older query is ignored.
   */
  search(projectId: string, text: string): void {
    const query = text.trim().slice(0, SEARCH_MAX_LENGTH);
    const requestId = ++this.requestCounter;
    this.clearTimer();
    this.errorState.set(null);
    if (query.length < SEARCH_MIN_LENGTH) {
      this.resultsState.set([]);
      this.statusState.set('idle');
      return;
    }
    this.statusState.set('searching');
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run(projectId, query, requestId);
    }, SEARCH_DEBOUNCE_MS);
  }

  private async run(projectId: string, query: string, requestId: number): Promise<void> {
    try {
      const results = await this.port.search(projectId, query, SEARCH_LIMIT);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.resultsState.set(results);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.resultsState.set([]);
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
