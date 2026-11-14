import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { isFinal } from '../../domain/feedback/forecast-link';
import { Forecast } from '../../domain/forecasts/forecast';
import { ForecastStore } from '../forecasts/forecast.store';
import { ForecastsPort } from '../forecasts/forecasts.port';

export const ALREADY_RESOLVED_CODE = 'forecast.already_resolved';

/**
 * Linking the open forecast to an issue of the tracker, and taking the link away. The answer of the
 * API is the forecast as it now is, and it replaces the one in `ForecastStore`, so the fact appears
 * on the range bar at once, without a reload. A failure stays in `error` and never ends the page.
 * Provided per page: it belongs to the forecast that is open.
 */
@Injectable()
export class ForecastLinkStore {
  private readonly port = inject(ForecastsPort);
  private readonly forecasts = inject(ForecastStore);

  private readonly busyState = signal(false);
  private readonly errorState = signal<AppError | null>(null);
  private readonly changesState = signal(0);

  readonly busy = this.busyState.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** Counts successful changes of the link; the page announces each one. */
  readonly changes = this.changesState.asReadonly();

  /** The current link: the actual time makes it final. */
  readonly current = computed(() => this.forecasts.current()?.link ?? null);
  readonly final = computed(() => isFinal(this.current()));

  /** `true` when the link was made. The reason of a failure is in `error`. */
  async link(projectId: string, forecastId: string, issueKey: string): Promise<boolean> {
    return this.run(projectId, forecastId, () => this.port.link(projectId, forecastId, issueKey));
  }

  async unlink(projectId: string, forecastId: string): Promise<boolean> {
    return this.run(projectId, forecastId, () => this.port.unlink(projectId, forecastId));
  }

  clearError(): void {
    this.errorState.set(null);
  }

  private async run(
    projectId: string,
    forecastId: string,
    call: () => Promise<Forecast>,
  ): Promise<boolean> {
    if (this.busyState()) {
      return false;
    }
    this.busyState.set(true);
    this.errorState.set(null);
    try {
      const forecast = await call();
      if (this.forecasts.current()?.id !== forecastId) {
        // The user moved to another forecast meanwhile: that one is not ours to replace.
        return true;
      }
      this.forecasts.replace(forecast);
      this.changesState.update((count) => count + 1);
      return true;
    } catch (error) {
      const appError = asAppError(error);
      this.errorState.set(appError);
      if (appError.code === ALREADY_RESOLVED_CODE) {
        // The actual time arrived (an import ran): show the forecast as it is now.
        await this.forecasts.load(projectId, forecastId);
      }
      return false;
    } finally {
      this.busyState.set(false);
    }
  }
}
