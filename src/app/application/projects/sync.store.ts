import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { SyncKind, SyncRun, isActive } from '../../domain/projects/sync';
import { LoadStatus } from '../common/load-status';
import { SyncPort } from './sync.port';

/** Poll every 2 s for the first minute, then every 5 s. */
export const FAST_POLL_MS = 2000;
export const SLOW_POLL_MS = 5000;
export const FAST_POLL_WINDOW_MS = 60_000;
/** This many failed polls in a row end the polling: the connection is considered lost. */
export const MAX_POLL_FAILURES = 3;

const ALREADY_RUNNING = 'sync.already_running';

/**
 * The imports of one project and the polling of the active one. The timer exists only while a run
 * is active and the store is alive: it stops on a finished run, on too many failed polls and on
 * destroy, so leaving the page leaves no timer behind.
 */
@Injectable()
export class SyncStore implements OnDestroy {
  private readonly port = inject(SyncPort);
  private requestCounter = 0;
  private projectId: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private elapsedMs = 0;
  private failures = 0;
  private watchedId: string | null = null;
  private destroyed = false;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly runsState = signal<readonly SyncRun[]>([]);
  private readonly startingState = signal(false);
  private readonly startErrorState = signal<AppError | null>(null);
  private readonly alreadyRunningState = signal(false);
  private readonly lostConnectionState = signal(false);
  private readonly finishedState = signal<SyncRun | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly runs = this.runsState.asReadonly();
  readonly starting = this.startingState.asReadonly();
  /** Starting failed (anything but "already running", which is not an error). */
  readonly startError = this.startErrorState.asReadonly();
  /** The server had a run already: the store follows it instead. */
  readonly alreadyRunning = this.alreadyRunningState.asReadonly();
  /** Polling gave up after repeated failures; `refresh` starts it again. */
  readonly lostConnection = this.lostConnectionState.asReadonly();
  /** The run this store was following when it ended (a signal for pages to refresh their data). */
  readonly finished = this.finishedState.asReadonly();

  readonly active = computed(() => this.runsState().find(isActive) ?? null);

  /** Loads the runs of a project; an active one is followed at once. */
  async load(projectId: string): Promise<void> {
    this.stopPolling();
    this.projectId = projectId;
    this.watchedId = null;
    this.failures = 0;
    this.lostConnectionState.set(false);
    this.finishedState.set(null);
    this.alreadyRunningState.set(false);
    this.startErrorState.set(null);
    this.statusState.set('loading');
    this.errorState.set(null);
    const requestId = ++this.requestCounter;
    try {
      const runs = await this.port.listRuns(projectId);
      if (this.stale(requestId)) {
        return;
      }
      this.runsState.set(runs);
      this.statusState.set('ready');
      this.followActive();
    } catch (error) {
      if (this.stale(requestId)) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /**
   * Queues a run and follows it. "Already running" is not a failure: the active run is taken from
   * the list and followed, and `alreadyRunning` tells the page to say so.
   */
  async start(kind: SyncKind): Promise<void> {
    const projectId = this.projectId;
    if (projectId === null || this.startingState()) {
      return;
    }
    const requestId = ++this.requestCounter;
    this.startingState.set(true);
    this.startErrorState.set(null);
    this.alreadyRunningState.set(false);
    this.finishedState.set(null);
    try {
      this.watchedId = await this.port.start(projectId, kind);
    } catch (error) {
      const appError = asAppError(error);
      if (appError.code === ALREADY_RUNNING) {
        this.alreadyRunningState.set(true);
      } else {
        if (!this.stale(requestId)) {
          this.startErrorState.set(appError);
          this.startingState.set(false);
        }
        return;
      }
    }
    try {
      const runs = await this.port.listRuns(projectId);
      if (this.stale(requestId)) {
        return;
      }
      this.runsState.set(runs);
      this.statusState.set('ready');
      this.failures = 0;
      this.lostConnectionState.set(false);
      this.followActive();
    } catch (error) {
      if (!this.stale(requestId)) {
        this.errorState.set(asAppError(error));
        this.lostConnectionState.set(true);
      }
    } finally {
      if (!this.stale(requestId)) {
        this.startingState.set(false);
      }
    }
  }

  /** "Refresh" after the connection was lost (or just to look again): reload and follow. */
  async refresh(): Promise<void> {
    if (this.projectId !== null) {
      await this.load(this.projectId);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopPolling();
  }

  private stale(requestId: number): boolean {
    return this.destroyed || requestId !== this.requestCounter;
  }

  /** Starts polling when a run is active; otherwise reports a run this store was following as finished. */
  private followActive(): void {
    const active = this.active();
    if (active !== null) {
      this.watchedId ??= active.id;
      this.schedule();
      return;
    }
    this.stopPolling();
    if (this.watchedId !== null) {
      const watched = this.runsState().find((run) => run.id === this.watchedId) ?? null;
      this.finishedState.set(watched);
      this.watchedId = null;
    }
  }

  private schedule(): void {
    if (this.destroyed || this.timer !== null) {
      return;
    }
    const delay = this.elapsedMs < FAST_POLL_WINDOW_MS ? FAST_POLL_MS : SLOW_POLL_MS;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.elapsedMs += delay;
      void this.poll();
    }, delay);
  }

  private async poll(): Promise<void> {
    const projectId = this.projectId;
    if (projectId === null || this.destroyed) {
      return;
    }
    const requestId = this.requestCounter;
    try {
      const runs = await this.port.listRuns(projectId);
      if (this.stale(requestId)) {
        return;
      }
      this.failures = 0;
      this.runsState.set(runs);
      this.followActive();
    } catch {
      if (this.stale(requestId)) {
        return;
      }
      this.failures++;
      if (this.failures >= MAX_POLL_FAILURES) {
        this.stopPolling();
        this.lostConnectionState.set(true);
      } else {
        this.schedule();
      }
    }
  }

  private stopPolling(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.elapsedMs = 0;
  }
}
