import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { Facets } from '../../domain/forecasts/facets';
import { SessionStore } from '../auth/session.store';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { LoadStatus } from '../common/load-status';
import { FacetsPort } from './facets.port';

/** Facets of the project the form works with; an answer is cached for the rest of the session. */
@Injectable({ providedIn: 'root' })
export class FacetsStore {
  private readonly port = inject(FacetsPort);
  private readonly cache = new Map<string, Facets>();
  private requestCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly facetsState = signal<Facets | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** Facets of the project requested last; `null` until they are loaded. */
  readonly facets = this.facetsState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  /** An answer to an older request is ignored when a newer one was started. */
  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.errorState.set(null);
    const cached = this.cache.get(projectId);
    if (cached !== undefined) {
      this.facetsState.set(cached);
      this.statusState.set('ready');
      return;
    }
    this.facetsState.set(null);
    this.statusState.set('loading');
    try {
      const facets = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.cache.set(projectId, facets);
      this.facetsState.set(facets);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  reset(): void {
    this.requestCounter++;
    this.cache.clear();
    this.facetsState.set(null);
    this.errorState.set(null);
    this.statusState.set('idle');
  }
}
