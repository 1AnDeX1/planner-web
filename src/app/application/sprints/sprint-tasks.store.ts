import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { ForecastListItem } from '../../domain/feedback/forecast-list-item';
import { Forecast } from '../../domain/forecasts/forecast';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { ForecastsPort } from '../forecasts/forecasts.port';
import { BacklogPort } from './backlog.port';
import { BacklogAccess } from '../../domain/sprints/backlog';

/** The contract allows 100 rows a page; at most this many forecasts are read. */
const PAGE_SIZE = 100;
export const TASK_LIST_MAX = 1000;

/** What a plan shows about a task besides its numbers: the result of a plan names only ids. */
export interface TaskInfo {
  readonly title: string;
  /** The key of the linked issue, when there is one. */
  readonly issueKey: string | null;
}

/**
 * Where the tasks of a plan come from: the user's own forecasts of the project (the list a plan
 * picks from, and the titles and keys of the tasks it already has) and whether the tracker of the
 * project has a backlog to take issues from.
 */
@Injectable()
export class SprintTasksStore {
  private readonly port = inject(ForecastsPort);
  private readonly backlog = inject(BacklogPort);
  private accessCounter = 0;
  private generation = 0;
  private listCounter = 0;
  private projectId: string | null = null;
  /** Ids asked for one by one already, so a failure is not repeated on every change. */
  private readonly asked = new Set<string>();

  private readonly infoState = signal<ReadonlyMap<string, TaskInfo>>(new Map());
  private readonly forecastsState = signal<readonly ForecastListItem[]>([]);
  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly totalState = signal(0);
  private readonly accessState = signal<{
    readonly projectId: string;
    readonly value: BacklogAccess;
  } | null>(null);

  /** What the tracker of the project can do; `null` while unknown (loading, or it failed). */
  backlogAccess(projectId: string): BacklogAccess | null {
    const access = this.accessState();
    return access !== null && access.projectId === projectId ? access.value : null;
  }

  /** Title and key by forecast id, for the ids seen so far. */
  readonly info = this.infoState.asReadonly();
  /** The user's forecasts, newest first. */
  readonly forecasts = this.forecastsState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** How many forecasts the server has; larger than `forecasts().length` when the list was cut. */
  readonly total = this.totalState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  /** The first thing a page asks for: it also makes the store belong to the project. */
  async loadAccess(projectId: string): Promise<void> {
    this.useProject(projectId);
    const requestId = ++this.accessCounter;
    try {
      const value = await this.backlog.getAccess(projectId);
      if (requestId === this.accessCounter) {
        this.accessState.set({ projectId, value });
      }
    } catch {
      // Not an error for the user: the backlog dialog then shows what the tracker answers.
    }
  }

  /** Reads the list again; what was read before stays visible meanwhile. */
  async load(projectId: string): Promise<void> {
    this.useProject(projectId);
    const requestId = ++this.listCounter;
    this.errorState.set(null);
    this.statusState.set('loading');
    const collected: ForecastListItem[] = [];
    try {
      let total = 0;
      for (let page = 1; ; page++) {
        const answer = await this.port.list(projectId, page, PAGE_SIZE);
        if (requestId !== this.listCounter) {
          return;
        }
        total = answer.totalCount;
        collected.push(...answer.items);
        if (answer.items.length === 0 || collected.length >= Math.min(total, TASK_LIST_MAX)) {
          break;
        }
      }
      const items = collected.slice(0, TASK_LIST_MAX);
      this.forecastsState.set(items);
      this.totalState.set(total);
      this.remember(
        items.map((item) => [
          item.id,
          { title: item.title, issueKey: item.link?.issueKey ?? null },
        ]),
      );
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.listCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** Learns the titles of tasks a plan has: from the list, and one by one for what it lacks. */
  async ensure(projectId: string, forecastIds: readonly string[]): Promise<void> {
    this.useProject(projectId);
    if (forecastIds.every((id) => this.infoState().has(id))) {
      return;
    }
    const generation = this.generation;
    if (this.statusState() === 'idle' || this.statusState() === 'error') {
      await this.load(projectId);
    }
    if (generation !== this.generation || this.statusState() !== 'ready') {
      return;
    }
    const missing = forecastIds.filter((id) => !this.infoState().has(id) && !this.asked.has(id));
    for (const id of missing) {
      this.asked.add(id);
      try {
        const forecast = await this.port.get(projectId, id);
        if (generation !== this.generation) {
          return;
        }
        this.add(forecast);
      } catch {
        // The row then shows no title; its numbers are still right.
      }
    }
  }

  /** A forecast made just now. */
  add(forecast: Forecast): void {
    this.remember([
      [forecast.id, { title: forecast.input.title, issueKey: forecast.link?.issueKey ?? null }],
    ]);
  }

  /** Tasks known from elsewhere (a batch made from the backlog). */
  remember(entries: readonly (readonly [string, TaskInfo])[]): void {
    this.infoState.update((map) => {
      const next = new Map(map);
      for (const [id, info] of entries) {
        // A refusal made from the backlog is not linked to its issue: a key learned from the batch
        // is kept when a later answer has none.
        next.set(id, { ...info, issueKey: info.issueKey ?? next.get(id)?.issueKey ?? null });
      }
      return next;
    });
  }

  reset(): void {
    this.generation++;
    this.listCounter++;
    this.accessCounter++;
    this.accessState.set(null);
    this.projectId = null;
    this.asked.clear();
    this.infoState.set(new Map());
    this.forecastsState.set([]);
    this.totalState.set(0);
    this.errorState.set(null);
    this.statusState.set('idle');
  }

  private useProject(projectId: string): void {
    if (this.projectId !== projectId) {
      this.reset();
      this.projectId = projectId;
    }
  }
}
