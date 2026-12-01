import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { applyRecalcState, excludedOutsideList } from '../../domain/forecasts/analog';
import { ExclusionReason, Forecast } from '../../domain/forecasts/forecast';
import {
  ForecastDiff,
  ForecastSnapshot,
  diffForecasts,
  snapshotOf,
  snapshotOfPrevious,
} from '../../domain/forecasts/forecast-diff';
import {
  EMPTY_RECALC_STATE,
  RecalcState,
  addForced,
  excludeAnalog,
  fromForecast,
  recalcStateEquals,
  restoreAllAnalogs,
  restoreAnalog,
  setEstimate,
} from '../../domain/forecasts/recalc-state';
import { ForecastStore } from './forecast.store';
import { ForecastsPort } from './forecasts.port';

export const HISTORY_LIMIT = 20;
export const ESTIMATE_DEBOUNCE_MS = 600;
export const CHANGE_VISIBLE_MS = 8000;
export const HIGHLIGHT_MS = 2000;

export const CONCURRENT_UPDATE_CODE = 'forecast.concurrent_update';

/**
 * What the user did to the analogs of the open forecast, and the recalculations that follow.
 *
 * - The server stores the actions and every forecast carries them (`userActions`): that is where
 *   the state comes from, after a refusal too.
 * - The wanted state (`state`) changes at once, so a click is visible without waiting; the server's
 *   answer replaces the forecast in `ForecastStore` (the one copy every part of the page reads).
 * - At most one request is in flight. Actions that arrive meanwhile are merged: when the request
 *   ends, one more is sent with the newest state.
 * - A failed request puts the state back to the last one the server answered with; a 409 reloads
 *   the forecast and does not retry. `undo` sends the previous state of this page's history.
 *
 * Provided per page (not root): it belongs to the forecast that is open.
 */
@Injectable()
export class RecalcStore {
  private readonly port = inject(ForecastsPort);
  private readonly forecasts = inject(ForecastStore);

  private readonly stateSignal = signal<RecalcState>(EMPTY_RECALC_STATE);
  private readonly historySignal = signal<readonly RecalcState[]>([]);
  private readonly busySignal = signal(false);
  private readonly errorSignal = signal<AppError | null>(null);
  private readonly conflictSignal = signal(false);
  private readonly previousSignal = signal<ForecastSnapshot | null>(null);
  private readonly changeVisible = signal(false);
  private readonly highlightedSignal = signal<ReadonlySet<string>>(new Set());
  private readonly updatesSignal = signal(0);
  private readonly refusedByActionSignal = signal(false);

  /** The state the server last answered with, and the history that led to it. */
  private committed: RecalcState = EMPTY_RECALC_STATE;
  private committedHistory: readonly RecalcState[] = [];
  /** The state of a request that failed, for "try again". */
  private failed: RecalcState | null = null;

  private boundId: string | null = null;
  private lastApplied: Forecast | null = null;
  private generation = 0;
  private inFlight = false;
  private estimateTimer: ReturnType<typeof setTimeout> | null = null;
  private changeTimer: ReturnType<typeof setTimeout> | null = null;
  private highlightTimer: ReturnType<typeof setTimeout> | null = null;

  readonly state = this.stateSignal.asReadonly();
  readonly history = this.historySignal.asReadonly();
  readonly busy = this.busySignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();
  readonly conflict = this.conflictSignal.asReadonly();
  /** The numbers of the revision the last recalculation replaced ("was"). */
  readonly previousForecast = this.previousSignal.asReadonly();
  /** Issues the user just acted on, for a short highlight. */
  readonly highlighted = this.highlightedSignal.asReadonly();
  /** Counts successful recalculations; the page announces each one. */
  readonly updates = this.updatesSignal.asReadonly();
  /** An action on this page turned a forecast with a range into the refusal now shown. */
  readonly refusedByAction = this.refusedByActionSignal.asReadonly();

  readonly canUndo = computed(() => this.historySignal().length > 0);
  /** A network or server failure can be tried again; a rejected state (400) cannot. */
  readonly canRetry = computed(() => {
    const error = this.errorSignal();
    return error !== null && (error.status === 0 || error.status >= 500 || error.status === 429);
  });

  /** "Was -> now" for the chip: visible for a few seconds after a recalculation. */
  readonly change = computed<ForecastDiff | null>(() => {
    const was = this.previousSignal();
    const current = this.forecasts.current();
    if (!this.changeVisible() || was === null || current === null) {
      return null;
    }
    return diffForecasts(was, snapshotOf(current));
  });

  /**
   * The analogs as the user wants them: the forecast's list with the wanted state on top (which
   * differs from the server's only while a request is on its way). A refusal has no list.
   */
  readonly analogs = computed(() =>
    applyRecalcState(this.forecasts.current()?.analogs ?? [], this.stateSignal()),
  );

  /** How many excluded issues have no analog in that list. */
  readonly excludedElsewhere = computed(
    () => excludedOutsideList(this.analogs(), this.stateSignal()).length,
  );

  constructor() {
    effect(() => {
      const forecast = this.forecasts.current();
      untracked(() => this.onForecast(forecast));
    });
    inject(DestroyRef).onDestroy(() => this.dispose());
  }

  exclude(issueId: string, reason: ExclusionReason): void {
    this.act(excludeAnalog(this.stateSignal(), issueId, reason), issueId);
  }

  restore(issueId: string): void {
    this.act(restoreAnalog(this.stateSignal(), issueId), issueId);
  }

  addForced(issueId: string): void {
    this.act(addForced(this.stateSignal(), issueId), issueId);
  }

  /** One action, whatever the number of exclusions; it does not need any history. */
  restoreAll(): void {
    this.act(restoreAllAnalogs(this.stateSignal()));
  }

  /**
   * The wanted estimate changes at once; the request waits until typing pauses. A burst of
   * changes is one step of the history.
   */
  setEstimate(minutes: number | null): void {
    const current = this.stateSignal();
    const next = setEstimate(current, minutes);
    if (recalcStateEquals(current, next)) {
      return;
    }
    if (this.estimateTimer === null) {
      this.pushHistory(current);
    } else {
      clearTimeout(this.estimateTimer);
    }
    this.stateSignal.set(next);
    this.beginAction();
    this.estimateTimer = setTimeout(() => {
      this.estimateTimer = null;
      this.request();
    }, ESTIMATE_DEBOUNCE_MS);
  }

  /** Goes back one action and recalculates with that state. */
  undo(): void {
    const history = this.historySignal();
    if (history.length === 0) {
      return;
    }
    this.cancelEstimateTimer();
    this.historySignal.set(history.slice(0, -1));
    this.stateSignal.set(history[history.length - 1]);
    this.beginAction();
    this.request();
  }

  /** Sends again what failed. */
  retry(): void {
    const target = this.failed;
    if (target === null) {
      return;
    }
    this.failed = null;
    this.act(target);
  }

  dismissChange(): void {
    this.clearChangeTimer();
    this.changeVisible.set(false);
  }

  private act(next: RecalcState, touchedId?: string): void {
    this.cancelEstimateTimer();
    const current = this.stateSignal();
    if (recalcStateEquals(current, next)) {
      return;
    }
    this.pushHistory(current);
    this.stateSignal.set(next);
    this.beginAction();
    if (touchedId !== undefined) {
      this.highlight(touchedId);
    }
    this.request();
  }

  private beginAction(): void {
    this.errorSignal.set(null);
    this.conflictSignal.set(false);
    this.failed = null;
  }

  private pushHistory(state: RecalcState): void {
    this.historySignal.update((history) => [...history, state].slice(-HISTORY_LIMIT));
  }

  private request(): void {
    // One request at a time: when it ends, the newest state is sent (see `flush`).
    if (!this.inFlight) {
      void this.flush();
    }
  }

  private async flush(): Promise<void> {
    const base = this.forecasts.current();
    const sent = this.stateSignal();
    if (base === null) {
      return;
    }
    if (recalcStateEquals(sent, this.committed)) {
      this.busySignal.set(false);
      return;
    }
    const generation = this.generation;
    const historyLength = this.historySignal().length;
    this.inFlight = true;
    this.busySignal.set(true);
    try {
      const result = await this.port.recalculate(base.projectId, base.id, sent);
      if (generation !== this.generation) {
        return;
      }
      this.onSuccess(base, sent, historyLength, result);
    } catch (error) {
      if (generation !== this.generation) {
        return;
      }
      await this.onFailure(base, sent, asAppError(error), generation);
    } finally {
      if (generation === this.generation) {
        this.inFlight = false;
        const waiting = this.estimateTimer !== null;
        if (!waiting && !recalcStateEquals(this.stateSignal(), this.committed)) {
          void this.flush();
        } else {
          this.busySignal.set(false);
        }
      }
    }
  }

  private onSuccess(
    base: Forecast,
    sent: RecalcState,
    historyLength: number,
    result: Forecast,
  ): void {
    const answered = fromForecast(result);
    // Nothing newer was asked for meanwhile: what the server stored is now the wanted state. Newer
    // actions stay as they are and are sent next.
    if (this.estimateTimer === null && recalcStateEquals(this.stateSignal(), sent)) {
      this.stateSignal.set(answered);
    }
    this.committed = answered;
    this.committedHistory = this.historySignal().slice(0, historyLength);
    this.lastApplied = result;
    this.forecasts.replace(result);
    // A refusal that was one already stays as it was: this action did not cause it.
    if (result.status === 'ok' || base.status === 'ok') {
      this.refusedByActionSignal.set(result.status !== 'ok');
    }
    if (result.status === 'ok') {
      this.previousSignal.set(wasOf(base, result));
      this.showChange();
      this.updatesSignal.update((count) => count + 1);
    } else {
      this.previousSignal.set(snapshotOf(base));
      this.dismissChange();
    }
  }

  private async onFailure(
    base: Forecast,
    sent: RecalcState,
    error: AppError,
    generation: number,
  ): Promise<void> {
    this.cancelEstimateTimer();
    if (error.code === CONCURRENT_UPDATE_CODE) {
      // Someone else changed the forecast: show theirs, and do not repeat the request.
      await this.forecasts.load(base.projectId, base.id);
      const reloaded = this.forecasts.current();
      if (generation === this.generation && reloaded !== null && reloaded.id === base.id) {
        this.bind(reloaded);
        this.conflictSignal.set(true);
      }
      return;
    }
    this.stateSignal.set(this.committed);
    this.historySignal.set(this.committedHistory);
    this.failed = sent;
    this.errorSignal.set(error);
  }

  private onForecast(forecast: Forecast | null): void {
    if (forecast === null) {
      this.reset();
    } else if (forecast === this.lastApplied) {
      return;
    } else if (forecast.id !== this.boundId) {
      this.bind(forecast);
    } else if (!this.inFlight && this.estimateTimer === null) {
      // The same forecast again while nothing is going on: take over what it says. Other stored
      // actions mean it was changed elsewhere, so the history of this page no longer applies.
      if (
        this.historySignal().length === 0 ||
        !recalcStateEquals(fromForecast(forecast), this.committed)
      ) {
        this.bind(forecast);
      }
    }
  }

  /** Starts over from a forecast as the server has it. */
  private bind(forecast: Forecast): void {
    this.reset();
    const state = fromForecast(forecast);
    this.boundId = forecast.id;
    this.lastApplied = forecast;
    this.stateSignal.set(state);
    this.committed = state;
  }

  private reset(): void {
    this.generation++;
    this.inFlight = false;
    this.cancelEstimateTimer();
    this.clearChangeTimer();
    this.clearHighlightTimer();
    this.boundId = null;
    this.lastApplied = null;
    this.stateSignal.set(EMPTY_RECALC_STATE);
    this.committed = EMPTY_RECALC_STATE;
    this.committedHistory = [];
    this.historySignal.set([]);
    this.failed = null;
    this.busySignal.set(false);
    this.errorSignal.set(null);
    this.conflictSignal.set(false);
    this.previousSignal.set(null);
    this.changeVisible.set(false);
    this.highlightedSignal.set(new Set());
    this.refusedByActionSignal.set(false);
  }

  private showChange(): void {
    this.clearChangeTimer();
    this.changeVisible.set(true);
    this.changeTimer = setTimeout(() => {
      this.changeTimer = null;
      this.changeVisible.set(false);
    }, CHANGE_VISIBLE_MS);
  }

  private highlight(issueId: string): void {
    this.clearHighlightTimer();
    this.highlightedSignal.set(new Set([issueId]));
    this.highlightTimer = setTimeout(() => {
      this.highlightTimer = null;
      this.highlightedSignal.set(new Set());
    }, HIGHLIGHT_MS);
  }

  private cancelEstimateTimer(): void {
    if (this.estimateTimer !== null) {
      clearTimeout(this.estimateTimer);
      this.estimateTimer = null;
    }
  }

  private clearChangeTimer(): void {
    if (this.changeTimer !== null) {
      clearTimeout(this.changeTimer);
      this.changeTimer = null;
    }
  }

  private clearHighlightTimer(): void {
    if (this.highlightTimer !== null) {
      clearTimeout(this.highlightTimer);
      this.highlightTimer = null;
    }
  }

  private dispose(): void {
    this.generation++;
    this.cancelEstimateTimer();
    this.clearChangeTimer();
    this.clearHighlightTimer();
  }
}

/**
 * "Was": the numbers come from the response's `previous`; the confidence, which `previous` does not
 * carry, from the forecast this client held before, when that is the same revision.
 */
function wasOf(base: Forecast, result: Forecast): ForecastSnapshot {
  const previous = result.previous;
  if (previous === null) {
    return snapshotOf(base);
  }
  return snapshotOfPrevious(
    previous,
    previous.revision === base.revision ? base.confidence : undefined,
  );
}
