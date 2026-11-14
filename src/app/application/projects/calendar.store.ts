import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { ProjectCalendar, sameCalendar } from '../../domain/projects/calendar';
import {
  CalendarErrors,
  CalendarField,
  hasErrors,
  validateCalendar,
} from '../../domain/projects/calendar-validation';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { ProjectCalendarPort } from './project-calendar.port';
import { CalendarChanges } from './calendar-changes';

const FIELDS: readonly CalendarField[] = ['timeZone', 'workDays', 'workHours', 'holidays'];

/** The calendar of one project and the copy being edited. */
@Injectable()
export class CalendarStore {
  private readonly port = inject(ProjectCalendarPort);
  private readonly changes = inject(CalendarChanges);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly savedState = signal<ProjectCalendar | null>(null);
  private readonly draftState = signal<ProjectCalendar | null>(null);
  private readonly workDayMinutesState = signal<number | null>(null);
  private readonly savingState = signal(false);
  private readonly saveErrorState = signal<AppError | null>(null);
  private readonly serverErrorsState = signal<CalendarErrors>({});
  private readonly savedOnceState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly saved = this.savedState.asReadonly();
  readonly draft = this.draftState.asReadonly();
  /** The length of a working day the server derived from the saved calendar. */
  readonly workDayMinutes = this.workDayMinutesState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  /** A save failed for a reason that is not a field error (network, 5xx). */
  readonly saveError = this.saveErrorState.asReadonly();
  /** The calendar was saved while this store was open. */
  readonly savedOnce = this.savedOnceState.asReadonly();

  readonly dirty = computed(() => {
    const saved = this.savedState();
    const draft = this.draftState();
    return saved !== null && draft !== null && !sameCalendar(saved, draft);
  });

  /** The domain check of the draft and the field errors of the last answer of the server. */
  readonly errors = computed<CalendarErrors>(() => {
    const draft = this.draftState();
    const client = draft === null ? {} : validateCalendar(draft);
    const server = this.serverErrorsState();
    const merged: Partial<Record<CalendarField, readonly string[]>> = {};
    for (const field of FIELDS) {
      const codes = [...new Set([...(client[field] ?? []), ...(server[field] ?? [])])];
      if (codes.length > 0) {
        merged[field] = codes;
      }
    }
    return merged;
  });

  readonly valid = computed(() => !hasErrors(this.errors()));

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.saveErrorState.set(null);
    this.serverErrorsState.set({});
    this.savedOnceState.set(false);
    try {
      const snapshot = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.savedState.set(snapshot.calendar);
      this.draftState.set(snapshot.calendar);
      this.workDayMinutesState.set(snapshot.workDayMinutes);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** Replaces the edited calendar; the errors the server reported are cleared, the user is fixing them. */
  update(calendar: ProjectCalendar): void {
    this.draftState.set(calendar);
    this.serverErrorsState.set({});
    this.saveErrorState.set(null);
  }

  /** Throws away the edits. */
  reset(): void {
    this.draftState.set(this.savedState());
    this.serverErrorsState.set({});
    this.saveErrorState.set(null);
  }

  /**
   * Saves the edited calendar. On success the length of a working day other pages cache is
   * dropped, so the "working days" switch of a forecast takes the new value.
   */
  async save(): Promise<Outcome<null>> {
    const projectId = this.projectId;
    const draft = this.draftState();
    if (projectId === null || draft === null || !this.valid()) {
      return { ok: false, error: asAppError(null) };
    }
    this.savingState.set(true);
    this.saveErrorState.set(null);
    try {
      const snapshot = await this.port.save(projectId, draft);
      this.savedState.set(snapshot.calendar);
      this.draftState.set(snapshot.calendar);
      this.workDayMinutesState.set(snapshot.workDayMinutes);
      this.serverErrorsState.set({});
      this.savedOnceState.set(true);
      this.changes.notify();
      return { ok: true, value: null };
    } catch (error) {
      const appError = asAppError(error);
      const fields = Object.keys(appError.fieldErrors);
      if (fields.length > 0) {
        const server: Partial<Record<CalendarField, readonly string[]>> = {};
        for (const field of FIELDS) {
          const codes = appError.fieldErrors[field];
          if (codes !== undefined) {
            server[field] = codes;
          }
        }
        this.serverErrorsState.set(server);
      }
      this.saveErrorState.set(appError);
      return { ok: false, error: appError };
    } finally {
      this.savingState.set(false);
    }
  }
}
