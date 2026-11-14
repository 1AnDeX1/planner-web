import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { DurationUnit, FALLBACK_WORKDAY_MINUTES } from '../../domain/common/duration';
import { Forecast } from '../../domain/forecasts/forecast';
import { ForecastRequest } from '../../domain/forecasts/forecast-request';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { ProjectCalendarPort } from '../projects/project-calendar.port';
import { CalendarChanges } from '../projects/calendar-changes';
import { ForecastsPort } from './forecasts.port';
import { UnitPreferenceStore } from './unit-preference.store';

/** `not-found`: the forecast does not exist or belongs to someone else (the API cannot tell). */
export type ForecastLoadStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

export type CreateOutcome =
  | { readonly ok: true; readonly forecast: Forecast }
  | { readonly ok: false; readonly error: AppError };

export interface Workday {
  readonly minutes: number;
  /** True while the project's real value is unknown: days are then only a rough guide. */
  readonly approximate: boolean;
}

const FALLBACK_WORKDAY: Workday = { minutes: FALLBACK_WORKDAY_MINUTES, approximate: true };

/** The forecast being shown, and how durations are shown (unit, working-day length). */
@Injectable({ providedIn: 'root' })
export class ForecastStore {
  private readonly port = inject(ForecastsPort);
  private readonly calendar = inject(ProjectCalendarPort);
  private readonly preference = inject(UnitPreferenceStore);
  private readonly workdays = new Map<string, Workday>();
  private requestCounter = 0;
  private workdayCounter = 0;
  /** The project whose working day was asked for last (asked again after a calendar change). */
  private workdayProjectId: string | null = null;

  private readonly currentState = signal<Forecast | null>(null);
  private readonly statusState = signal<ForecastLoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly workdayState = signal<Workday>(FALLBACK_WORKDAY);

  readonly current = this.currentState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly unit = this.preference.unit;
  readonly workday = this.workdayState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
    // A saved calendar changes the length of a working day: forget what was cached and ask again.
    const calendarChanges = inject(CalendarChanges);
    let seenVersion = calendarChanges.version();
    effect(() => {
      const version = calendarChanges.version();
      untracked(() => {
        if (version === seenVersion) {
          return;
        }
        seenVersion = version;
        this.workdays.clear();
        if (this.workdayProjectId !== null) {
          void this.loadWorkday(this.workdayProjectId);
        }
      });
    });
  }

  setUnit(unit: DurationUnit): void {
    this.preference.setUnit(unit);
  }

  /**
   * Opens a forecast of the project. The forecast that is already shown stays on screen while it
   * is fetched again; an answer to an older request is ignored when a newer one was started.
   */
  async load(projectId: string, forecastId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    const alreadyShown = this.currentState()?.id === forecastId;
    this.errorState.set(null);
    if (!alreadyShown) {
      this.currentState.set(null);
      this.statusState.set('loading');
    }
    void this.loadWorkday(projectId);
    try {
      const forecast = await this.port.get(projectId, forecastId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.currentState.set(forecast);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      const appError = asAppError(error);
      this.currentState.set(null);
      this.errorState.set(appError);
      this.statusState.set(appError.status === 404 ? 'not-found' : 'error');
    }
  }

  /**
   * Creates a forecast; the caller opens `/forecasts/:id` on success. A failure is returned, not
   * kept: the form shows it (field errors beside the fields).
   */
  async create(projectId: string, request: ForecastRequest): Promise<CreateOutcome> {
    try {
      const forecast = await this.port.create(projectId, request);
      this.requestCounter++;
      this.currentState.set(forecast);
      this.errorState.set(null);
      this.statusState.set('ready');
      void this.loadWorkday(projectId);
      return { ok: true, forecast };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    }
  }

  /**
   * Makes a forecast the current one: the result of a recalculation. The result, the range and the
   * analogs all read `current`, so there is one copy. A fetch that is still under way is ignored.
   */
  replace(forecast: Forecast): void {
    this.requestCounter++;
    this.currentState.set(forecast);
    this.errorState.set(null);
    this.statusState.set('ready');
  }

  reset(): void {
    this.requestCounter++;
    this.workdayCounter++;
    this.workdays.clear();
    this.workdayProjectId = null;
    this.currentState.set(null);
    this.errorState.set(null);
    this.statusState.set('idle');
    this.workdayState.set(FALLBACK_WORKDAY);
  }

  /** The working day of a project, for pages that show durations without opening a forecast. */
  prepareWorkday(projectId: string): Promise<void> {
    return this.loadWorkday(projectId);
  }

  /** The working day only matters for days; a failure keeps the approximate fallback. */
  private async loadWorkday(projectId: string): Promise<void> {
    this.workdayProjectId = projectId;
    const cached = this.workdays.get(projectId);
    if (cached !== undefined) {
      this.workdayState.set(cached);
      return;
    }
    const requestId = ++this.workdayCounter;
    this.workdayState.set(FALLBACK_WORKDAY);
    try {
      const minutes = await this.calendar.getWorkdayMinutes(projectId);
      if (requestId !== this.workdayCounter || !(minutes > 0)) {
        return;
      }
      const workday: Workday = { minutes, approximate: false };
      this.workdays.set(projectId, workday);
      this.workdayState.set(workday);
    } catch {
      // Not an error for the user: days stay marked as approximate.
    }
  }
}
