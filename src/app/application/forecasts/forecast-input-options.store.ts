import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { ForecastInputOptions } from '../../domain/forecasts/forecast-input-options';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { ForecastInputOptionsPort } from './forecast-input-options.port';

/**
 * The options of the form of the project it works with. They change after every import (the
 * counts, the types that have enough history), so each opening of the form asks again; what was
 * loaded before is shown meanwhile.
 */
@Injectable({ providedIn: 'root' })
export class ForecastInputOptionsStore {
  private readonly port = inject(ForecastInputOptionsPort);
  private readonly cache = new Map<string, ForecastInputOptions>();
  private requestCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly optionsState = signal<ForecastInputOptions | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** Options of the project requested last; 
ull until they are loaded. */
  readonly options = this.optionsState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  /** An answer to an older request is ignored when a newer one was started. */
  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.errorState.set(null);
    const cached = this.cache.get(projectId);
    this.optionsState.set(cached ?? null);
    this.statusState.set(cached === undefined ? 'loading' : 'ready');
    try {
      const options = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.cache.set(projectId, options);
      this.optionsState.set(options);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter || cached !== undefined) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  reset(): void {
    this.requestCounter++;
    this.cache.clear();
    this.optionsState.set(null);
    this.errorState.set(null);
    this.statusState.set('idle');
  }
}
