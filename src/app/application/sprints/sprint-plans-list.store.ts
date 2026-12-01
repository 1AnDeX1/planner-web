import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { SprintPlanListPage } from '../../domain/sprints/sprint-plan';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { SprintPlansPort } from './sprint-plans.port';

export const PLANS_PAGE_SIZE = 20;

/**
 * The user's plans of one project, a page at a time as the server orders them (most recently changed
 * first). Provided per page; the answer to a request that a newer one replaced is ignored.
 */
@Injectable()
export class SprintPlansListStore {
  private readonly port = inject(SprintPlansPort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly pageState = signal<SprintPlanListPage | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly page = this.pageState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.requestCounter++);
  }

  async load(projectId: string, page = 1): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.statusState.set('loading');
    this.errorState.set(null);
    try {
      const answer = await this.port.list(projectId, page, PLANS_PAGE_SIZE);
      if (requestId !== this.requestCounter) {
        return;
      }
      // The last plan of a later page was deleted: show the page before.
      if (answer.items.length === 0 && page > 1) {
        await this.load(projectId, page - 1);
        return;
      }
      this.pageState.set(answer);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.pageState.set(null);
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** Deletes a plan and reads the page again; a failure is returned for the page to show. */
  async delete(planId: string): Promise<Outcome<void>> {
    const projectId = this.projectId;
    const page = this.pageState()?.page ?? 1;
    if (projectId === null) {
      return { ok: true, value: undefined };
    }
    try {
      await this.port.delete(projectId, planId);
    } catch (error) {
      const appError = asAppError(error);
      // Already gone (deleted elsewhere): the list only has to catch up.
      if (appError.status !== 404) {
        return { ok: false, error: appError };
      }
    }
    if (this.projectId === projectId) {
      await this.load(projectId, page);
    }
    return { ok: true, value: undefined };
  }
}
