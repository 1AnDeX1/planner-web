import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppError, CLIENT_UNEXPECTED, asAppError } from '../../domain/common/app-error';
import { TrackerAccountCandidate } from '../../domain/feedback/tracker-link';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { TrackerLinksPort } from './tracker-links.port';

export const CANDIDATE_MIN_LENGTH = 3;
export const CANDIDATE_MAX_LENGTH = 100;
export const CANDIDATE_DEBOUNCE_MS = 400;

export type CandidateSearchStatus = 'idle' | 'searching' | 'ready' | 'error';

/**
 * Whether the user has confirmed a tracker account for the project, and the search for oneself in
 * the tracker. The names the search returns are the user's to pick from and nothing more: they live
 * in `candidates` only, which `clearCandidates()` empties when the user picks, closes the dialog,
 * leaves the page or signs out. They are never logged, stored in the browser or kept in an error.
 */
@Injectable()
export class TrackerLinksStore {
  private readonly port = inject(TrackerLinksPort);
  private statusCounter = 0;
  private searchCounter = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly linkedState = signal<boolean | null>(null);
  private readonly errorState = signal<AppError | null>(null);
  private readonly busyState = signal(false);
  private readonly candidatesState = signal<readonly TrackerAccountCandidate[]>([]);
  private readonly searchStatusState = signal<CandidateSearchStatus>('idle');
  private readonly searchErrorState = signal<AppError | null>(null);
  private readonly changesState = signal(0);

  readonly status = this.statusState.asReadonly();
  /** `null` until the status is known. */
  readonly linked = this.linkedState.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** A claim or a revoke is under way. */
  readonly busy = this.busyState.asReadonly();
  readonly candidates = this.candidatesState.asReadonly();
  readonly searchStatus = this.searchStatusState.asReadonly();
  readonly searchError = this.searchErrorState.asReadonly();
  /** Grows with every claim or revoke the server has accepted: what hangs on the account is stale. */
  readonly changes = this.changesState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
    inject(DestroyRef).onDestroy(() => this.clearCandidates());
  }

  async load(projectId: string): Promise<void> {
    const requestId = ++this.statusCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.linkedState.set(null);
    try {
      const status = await this.port.getStatus(projectId);
      if (requestId !== this.statusCounter) {
        return;
      }
      this.linkedState.set(status.linked);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.statusCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /**
   * Looks for `text` among the people of the tracker once typing pauses. Fewer than
   * `CANDIDATE_MIN_LENGTH` characters search nothing and empty the list; an answer to an older
   * query is ignored.
   */
  search(projectId: string, text: string): void {
    const query = text.trim().slice(0, CANDIDATE_MAX_LENGTH);
    const requestId = ++this.searchCounter;
    this.clearTimer();
    this.searchErrorState.set(null);
    this.candidatesState.set([]);
    if (query.length < CANDIDATE_MIN_LENGTH) {
      this.searchStatusState.set('idle');
      return;
    }
    this.searchStatusState.set('searching');
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.runSearch(projectId, query, requestId);
    }, CANDIDATE_DEBOUNCE_MS);
  }

  /** Forgets the names and ignores a search that is still on its way. */
  clearCandidates(): void {
    this.searchCounter++;
    this.clearTimer();
    this.candidatesState.set([]);
    this.searchErrorState.set(null);
    this.searchStatusState.set('idle');
  }

  /** The names are dropped before the request goes out: they are not needed past the pick. */
  async claim(projectId: string, accountId: string): Promise<Outcome<void>> {
    this.clearCandidates();
    return this.command(async () => {
      const status = await this.port.claim(projectId, accountId);
      this.linkedState.set(status.linked);
      this.statusState.set('ready');
      this.changesState.update((count) => count + 1);
    });
  }

  async revoke(projectId: string): Promise<Outcome<void>> {
    return this.command(async () => {
      await this.port.revoke(projectId);
      this.linkedState.set(false);
      this.changesState.update((count) => count + 1);
    });
  }

  reset(): void {
    this.statusCounter++;
    this.clearCandidates();
    this.statusState.set('idle');
    this.linkedState.set(null);
    this.errorState.set(null);
    this.busyState.set(false);
  }

  private async command(run: () => Promise<void>): Promise<Outcome<void>> {
    if (this.busyState()) {
      return { ok: false, error: new AppError({ status: 0, code: CLIENT_UNEXPECTED }) };
    }
    this.busyState.set(true);
    try {
      await run();
      return { ok: true, value: undefined };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.busyState.set(false);
    }
  }

  private async runSearch(projectId: string, query: string, requestId: number): Promise<void> {
    try {
      const found = await this.port.searchCandidates(projectId, query);
      if (requestId !== this.searchCounter) {
        return;
      }
      this.candidatesState.set(found);
      this.searchStatusState.set('ready');
    } catch (error) {
      if (requestId !== this.searchCounter) {
        return;
      }
      this.searchErrorState.set(asAppError(error));
      this.searchStatusState.set('error');
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
