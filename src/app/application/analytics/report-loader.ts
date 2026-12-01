import { Signal, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { AnalyticsState } from './analytics-state';

/**
 * One report of the project being looked at, as a store holds it. Only the newest request may fill
 * it, so an answer that arrives late for another project is dropped. Nothing is written to storage
 * and nothing is worked out: `stateOf` only reads what the report says about itself.
 */
export class ReportLoader<T> {
  private requestCounter = 0;

  private readonly reportState = signal<T | null>(null);
  private readonly stateValue = signal<AnalyticsState>('idle');
  private readonly errorState = signal<AppError | null>(null);

  readonly report: Signal<T | null> = this.reportState.asReadonly();
  readonly state: Signal<AnalyticsState> = this.stateValue.asReadonly();
  readonly error: Signal<AppError | null> = this.errorState.asReadonly();

  constructor(private readonly stateOf: (report: T) => AnalyticsState) {}

  async load(fetch: () => Promise<T>): Promise<void> {
    const requestId = ++this.requestCounter;
    this.reportState.set(null);
    this.errorState.set(null);
    this.stateValue.set('loading');
    try {
      const report = await fetch();
      if (requestId !== this.requestCounter) {
        return;
      }
      this.reportState.set(report);
      this.stateValue.set(this.stateOf(report));
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      const appError = asAppError(error);
      this.errorState.set(appError);
      this.stateValue.set(appError.status === 403 ? 'forbidden' : 'error');
    }
  }

  /** The role may not read this report: said at once, without asking the server. */
  forbid(): void {
    this.reset();
    this.stateValue.set('forbidden');
  }

  reset(): void {
    this.requestCounter++;
    this.reportState.set(null);
    this.errorState.set(null);
    this.stateValue.set('idle');
  }
}
