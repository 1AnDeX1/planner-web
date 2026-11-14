import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  ESTIMATION_GROUP_BY,
  EstimationGroupBy,
  EstimationReport,
  isEstimationEmpty,
} from '../../domain/analytics/estimation-report';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { AnalyticsState } from './analytics-state';
import { EstimationAnalyticsPort } from './estimation-analytics.port';

/**
 * The team analytics of the estimates of the project being looked at, grouped by type or by
 * component. Same rules as the trust store: the API's data as it came, only the newest request
 * counts, a 403 (the user is not a team lead) is the state `forbidden`, nothing is stored.
 */
@Injectable()
export class EstimationStore {
  private readonly port = inject(EstimationAnalyticsPort);
  private requestCounter = 0;
  private loadedProjectId: string | null = null;

  private readonly reportState = signal<EstimationReport | null>(null);
  private readonly stateValue = signal<AnalyticsState>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly groupByState = signal<EstimationGroupBy>('type');

  readonly report = this.reportState.asReadonly();
  readonly state = this.stateValue.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly groupBy = this.groupByState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  async load(projectId: string): Promise<void> {
    this.loadedProjectId = projectId;
    const requestId = ++this.requestCounter;
    const groupBy = this.groupByState();
    this.reportState.set(null);
    this.errorState.set(null);
    this.stateValue.set('loading');
    try {
      const report = await this.port.get(projectId, groupBy);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.reportState.set(report);
      this.stateValue.set(isEstimationEmpty(report) ? 'empty' : 'ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      const appError = asAppError(error);
      this.errorState.set(appError);
      this.stateValue.set(appError.status === 403 ? 'forbidden' : 'error');
    }
  }

  /** Changes the grouping and asks again for the project already shown. */
  async setGroupBy(groupBy: EstimationGroupBy): Promise<void> {
    if (!ESTIMATION_GROUP_BY.includes(groupBy) || groupBy === this.groupByState()) {
      return;
    }
    this.groupByState.set(groupBy);
    if (this.loadedProjectId !== null) {
      await this.load(this.loadedProjectId);
    }
  }

  reset(): void {
    this.requestCounter++;
    this.loadedProjectId = null;
    this.reportState.set(null);
    this.errorState.set(null);
    this.stateValue.set('idle');
  }
}
