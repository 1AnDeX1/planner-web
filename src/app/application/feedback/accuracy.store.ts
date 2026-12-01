import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { AccuracyProfile } from '../../domain/feedback/accuracy';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { AccuracyPort } from './accuracy.port';

/**
 * The accuracy profile of the signed-in user in the project being looked at. A profile is kept for
 * the session (it changes only when forecasts get facts) and forgotten when the user signs out.
 * Nothing here is keyed by user: the profile is always the caller's own.
 */
@Injectable()
export class AccuracyStore {
  private readonly port = inject(AccuracyPort);
  private readonly cache = new Map<string, AccuracyProfile>();
  private requestCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly profileState = signal<AccuracyProfile | null>(null);
  private readonly errorState = signal<AppError | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly profile = this.profileState.asReadonly();
  readonly error = this.errorState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  /**
   * Shows the cached profile of the project at once. `refresh` asks the server again meanwhile
   * (a forecast may have got its fact since), and the fresh answer replaces the cached one.
   */
  async get(projectId: string, refresh = false): Promise<void> {
    const requestId = ++this.requestCounter;
    this.errorState.set(null);
    const cached = this.cache.get(projectId);
    if (cached !== undefined) {
      this.profileState.set(cached);
      this.statusState.set('ready');
      if (!refresh) {
        return;
      }
    } else {
      this.profileState.set(null);
      this.statusState.set('loading');
    }
    try {
      const profile = await this.port.getMine(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.cache.set(projectId, profile);
      this.profileState.set(profile);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      if (cached !== undefined) {
        // The cached profile stays on screen; a failed refresh is not worth an error over it.
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /**
   * Forgets every kept profile and asks again: the tracker account was confirmed or taken back, so
   * the numbers on the screen may be of an account that is no longer the user's. The account counts
   * for every project of its connection, hence all of them are forgotten.
   */
  reload(projectId: string): Promise<void> {
    this.cache.clear();
    return this.get(projectId);
  }

  reset(): void {
    this.requestCounter++;
    this.cache.clear();
    this.profileState.set(null);
    this.errorState.set(null);
    this.statusState.set('idle');
  }
}
