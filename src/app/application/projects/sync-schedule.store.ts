import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { AutoSyncMode, SyncSchedule } from '../../domain/projects/sync-schedule';
import { LoadStatus } from '../common/load-status';
import { SyncSchedulePort } from './sync-schedule.port';

/** The import schedule of one project. Provided per page. */
@Injectable()
export class SyncScheduleStore {
  private readonly port = inject(SyncSchedulePort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly scheduleState = signal<SyncSchedule | null>(null);
  private readonly savingState = signal(false);
  private readonly saveErrorState = signal<AppError | null>(null);
  private readonly savedState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly schedule = this.scheduleState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly saveError = this.saveErrorState.asReadonly();
  /** The last change was accepted. */
  readonly saved = this.savedState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
    });
  }

  async load(projectId: string): Promise<void> {
    this.projectId = projectId;
    this.scheduleState.set(null);
    this.errorState.set(null);
    this.saveErrorState.set(null);
    this.savedState.set(false);
    this.savingState.set(false);
    this.statusState.set('loading');
    await this.fetch(projectId, ++this.requestCounter);
  }

  /** Asks again and keeps what is shown meanwhile (an import has just finished). */
  async refresh(): Promise<void> {
    if (this.projectId !== null && !this.savingState()) {
      await this.fetch(this.projectId, ++this.requestCounter);
    }
  }

  async save(mode: AutoSyncMode): Promise<void> {
    const projectId = this.projectId;
    if (projectId === null || this.savingState()) {
      return;
    }
    const requestId = ++this.requestCounter;
    this.savingState.set(true);
    this.saveErrorState.set(null);
    this.savedState.set(false);
    try {
      const schedule = await this.port.update(projectId, mode);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.scheduleState.set(schedule);
      this.savedState.set(true);
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.saveErrorState.set(asAppError(error));
    }
    this.savingState.set(false);
  }

  private async fetch(projectId: string, requestId: number): Promise<void> {
    try {
      const schedule = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.scheduleState.set(schedule);
      this.errorState.set(null);
      this.statusState.set('ready');
    } catch (error) {
      // A failed refresh leaves the block as it was.
      if (requestId !== this.requestCounter || this.scheduleState() !== null) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }
}
