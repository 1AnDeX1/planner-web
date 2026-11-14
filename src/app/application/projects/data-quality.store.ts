import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { DataQuality } from '../../domain/projects/data-quality';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { DataQualityPort } from './data-quality.port';

/** The data-quality report of one project; an answer is cached until `invalidate` (an import finished). */
@Injectable()
export class DataQualityStore {
  private readonly port = inject(DataQualityPort);
  private readonly cache = new Map<string, DataQuality>();
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly reportState = signal<DataQuality | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly report = this.reportState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  /** Cached per project; `force` asks the server again. */
  async load(projectId: string, force = false): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.errorState.set(null);
    const cached = force ? undefined : this.cache.get(projectId);
    if (cached !== undefined) {
      this.reportState.set(cached);
      this.statusState.set('ready');
      return;
    }
    this.reportState.set(null);
    this.statusState.set('loading');
    try {
      const report = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.cache.set(projectId, report);
      this.reportState.set(report);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** The "refresh" button. */
  async refresh(): Promise<void> {
    if (this.projectId !== null) {
      await this.load(this.projectId, true);
    }
  }

  /** Forgets the cached report of a project (its data changed). */
  invalidate(projectId: string): void {
    this.cache.delete(projectId);
  }

  reset(): void {
    this.requestCounter++;
    this.cache.clear();
    this.projectId = null;
    this.reportState.set(null);
    this.errorState.set(null);
    this.statusState.set('idle');
  }
}
