import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  CreatedTrackerIssue,
  CreationFailureKind,
  IssueCreationAccess,
  TrackerIssueRequest,
  creationFailureKind,
} from '../../domain/feedback/tracker-issue';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { ForecastStore } from '../forecasts/forecast.store';
import { TrackerIssuePort } from './tracker-issue.port';

export interface CreationFailure {
  readonly kind: CreationFailureKind;
  readonly error: AppError;
}

/** Where the creation of an issue for one forecast stands. */
export interface IssueCreationState {
  readonly busy: boolean;
  readonly failure: CreationFailure | null;
  /** What the API said about the issue that was created in this session. */
  readonly created: CreatedTrackerIssue | null;
}

const IDLE: IssueCreationState = { busy: false, failure: null, created: null };

/** The failures that stay true after the dialog is closed: the page keeps warning about them. */
const LASTING: readonly CreationFailureKind[] = ['inProgress', 'unknown', 'createdNotLinked'];

/**
 * Creating issues from forecasts. The state is kept per forecast for as long as the forecast pages
 * are loaded, so a warning such as "the issue may exist" survives leaving the forecast and coming
 * back. Nothing is ever sent again by itself.
 */
@Injectable()
export class IssueCreationStore {
  private readonly port = inject(TrackerIssuePort);
  private readonly forecasts = inject(ForecastStore);
  private accessCounter = 0;
  /** Changes with the user: an answer asked for by the previous one is dropped. */
  private generation = 0;

  private readonly accessState = signal<{
    readonly projectId: string;
    readonly value: IssueCreationAccess;
  } | null>(null);
  private readonly statesState = signal<ReadonlyMap<string, IssueCreationState>>(new Map());

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  /** `null` while unknown (loading, or the request failed): then nothing is offered. */
  access(projectId: string): IssueCreationAccess | null {
    const access = this.accessState();
    return access !== null && access.projectId === projectId ? access.value : null;
  }

  state(forecastId: string): IssueCreationState {
    return this.statesState().get(forecastId) ?? IDLE;
  }

  /** Asks every time: the owner may have changed the setting since. */
  async loadAccess(projectId: string): Promise<void> {
    const requestId = ++this.accessCounter;
    try {
      const value = await this.port.getAccess(projectId);
      if (requestId === this.accessCounter) {
        this.accessState.set({ projectId, value });
      }
    } catch {
      // Not an error for the user: linking by hand still works.
      if (requestId === this.accessCounter) {
        this.accessState.set(null);
      }
    }
  }

  /** Does nothing while a request for this forecast is under way. */
  async create(projectId: string, forecastId: string, request: TrackerIssueRequest): Promise<void> {
    if (this.state(forecastId).busy) {
      return;
    }
    const generation = this.generation;
    this.set(forecastId, { busy: true, failure: null, created: null });
    try {
      const created = await this.port.create(projectId, forecastId, request);
      if (generation !== this.generation) {
        return;
      }
      this.set(forecastId, { busy: false, failure: null, created });
      if (this.forecasts.current()?.id === forecastId) {
        this.forecasts.replace(created.forecast);
      }
    } catch (error) {
      if (generation !== this.generation) {
        return;
      }
      const appError = asAppError(error);
      const kind = creationFailureKind(appError);
      this.set(forecastId, { busy: false, failure: { kind, error: appError }, created: null });
      if (appError.code === 'tracker.issue_creation_disabled') {
        await this.loadAccess(projectId);
      }
      if (kind === 'alreadyLinked' || kind === 'createdNotLinked') {
        // The forecast may have been linked meanwhile: show it as it is now.
        await this.refresh(projectId, forecastId);
      }
    }
  }

  /** Forgets a failure that has nothing more to say once its dialog is closed. */
  dismiss(forecastId: string): void {
    const state = this.state(forecastId);
    if (state.failure !== null && !LASTING.includes(state.failure.kind)) {
      this.set(forecastId, { ...state, failure: null });
    }
  }

  /**
   * Reads the forecast again. A creation that was "in progress" is then judged by what the forecast
   * says: if it is still not linked, the user may ask again.
   */
  async refresh(projectId: string, forecastId: string): Promise<void> {
    if (this.forecasts.current()?.id !== forecastId) {
      return;
    }
    await this.forecasts.load(projectId, forecastId);
    const state = this.state(forecastId);
    if (state.failure?.kind === 'inProgress') {
      this.set(forecastId, { ...state, failure: null });
    }
  }

  reset(): void {
    this.generation++;
    this.accessCounter++;
    this.accessState.set(null);
    this.statesState.set(new Map());
  }

  private set(forecastId: string, state: IssueCreationState): void {
    this.statesState.update((map) => new Map(map).set(forecastId, state));
  }
}
