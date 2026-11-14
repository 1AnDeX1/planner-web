import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  isTrustEmpty,
  TRUST_DEFAULT_MONTHS,
  TRUST_PERIOD_OPTIONS,
  TrustReport,
} from '../../domain/analytics/trust-report';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { AnalyticsState } from './analytics-state';
import { TrustPort } from './trust.port';

/**
 * The "can it be trusted" report of the project being looked at, for the chosen window. The data is
 * the API's as it came; nothing is worked out here. Only the newest request may fill the store, so
 * an answer that arrives late for another project or another window is dropped. Nothing is written
 * to storage, and the data is forgotten when the project changes or the user signs out.
 */
@Injectable()
export class TrustStore {
  private readonly port = inject(TrustPort);
  private requestCounter = 0;
  private loadedProjectId: string | null = null;

  private readonly reportState = signal<TrustReport | null>(null);
  private readonly stateValue = signal<AnalyticsState>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly monthsState = signal(TRUST_DEFAULT_MONTHS);

  readonly report = this.reportState.asReadonly();
  readonly state = this.stateValue.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** The window asked for, in calendar months. */
  readonly months = this.monthsState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  async load(projectId: string): Promise<void> {
    this.loadedProjectId = projectId;
    const requestId = ++this.requestCounter;
    const months = this.monthsState();
    this.reportState.set(null);
    this.errorState.set(null);
    this.stateValue.set('loading');
    try {
      const report = await this.port.get(projectId, months);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.reportState.set(report);
      this.stateValue.set(isTrustEmpty(report) ? 'empty' : 'ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      const appError = asAppError(error);
      this.errorState.set(appError);
      this.stateValue.set(appError.status === 403 ? 'forbidden' : 'error');
    }
  }

  /** Changes the window and asks again for the project already shown; other values are ignored. */
  async setMonths(months: number): Promise<void> {
    if (!TRUST_PERIOD_OPTIONS.includes(months) || months === this.monthsState()) {
      return;
    }
    this.monthsState.set(months);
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
