import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { ForecastAccuracy, isInsufficient } from '../../domain/feedback/accuracy';
import { ProjectOverview } from '../../domain/overview/overview';
import { LoadStatus } from '../common/load-status';
import { AccuracyPort } from '../feedback/accuracy.port';
import { OverviewPort } from './overview.port';

/**
 * The overview of one project. Provided per page: leaving it, or asking for another project, makes
 * the answers still on their way count for nothing.
 */
@Injectable()
export class OverviewStore {
  private readonly port = inject(OverviewPort);
  private readonly accuracyPort = inject(AccuracyPort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly overviewState = signal<ProjectOverview | null>(null);
  private readonly accuracyState = signal<ForecastAccuracy | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly overview = this.overviewState.asReadonly();
  /**
   * The share of the user's forecasts inside the range, as the profile gives it; `null` while it
   * has too few of them (the rule of the profile) or when it could not be asked.
   */
  readonly accuracy = this.accuracyState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
    });
  }

  async load(projectId: string): Promise<void> {
    this.projectId = projectId;
    this.overviewState.set(null);
    this.accuracyState.set(null);
    this.errorState.set(null);
    this.statusState.set('loading');
    await this.fetch(projectId, ++this.requestCounter);
  }

  /** Asks again and keeps what is shown meanwhile (an import has just finished). */
  async refresh(): Promise<void> {
    if (this.projectId !== null && this.statusState() === 'ready') {
      await this.fetch(this.projectId, ++this.requestCounter);
    }
  }

  private async fetch(projectId: string, requestId: number): Promise<void> {
    void this.loadAccuracy(projectId, requestId);
    try {
      const overview = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.overviewState.set(overview);
      this.errorState.set(null);
      this.statusState.set('ready');
    } catch (error) {
      // A failed refresh leaves the page as it was.
      if (requestId !== this.requestCounter || this.overviewState() !== null) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** The page is useful without this share, so a failure is not an error of the page. */
  private async loadAccuracy(projectId: string, requestId: number): Promise<void> {
    const accuracy = await this.accuracyPort.getMine(projectId).then(
      (profile) => (isInsufficient(profile) ? null : profile.forecasts),
      () => null,
    );
    if (requestId === this.requestCounter) {
      this.accuracyState.set(accuracy);
    }
  }
}
