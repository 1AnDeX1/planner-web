import { ExcludedEntry, ExclusionReason, Forecast, UserActions } from './forecast';

/**
 * The complete state of the user's actions on a forecast: what a recalculation is asked for. The
 * server stores it and answers with it (`userActions` and the estimate of the input); the client
 * always sends the whole of it back (see `contract/docs/forecasting.md`, "state of the forecast").
 * Issues are identified by `issueId`, as the contract does; `key` is only for display.
 *
 * An excluded issue stays excluded even when it is also added by hand (exclusion wins).
 */
export interface RecalcState extends UserActions {
  readonly userEstimateMinutes: number | null;
}

export const EMPTY_RECALC_STATE: RecalcState = {
  excluded: [],
  forced: [],
  userEstimateMinutes: null,
};

/**
 * Excludes an analog with a reason; excluding it again only changes the reason, and keeps the note
 * the entry already has. A new exclusion has no note: the UI has no field for one.
 */
export function excludeAnalog(
  state: RecalcState,
  issueId: string,
  reason: ExclusionReason,
): RecalcState {
  const note = state.excluded.find((entry) => entry.issueId === issueId)?.note ?? null;
  const others = state.excluded.filter((entry) => entry.issueId !== issueId);
  return { ...state, excluded: [...others, { issueId, reason, note }] };
}

export function restoreAnalog(state: RecalcState, issueId: string): RecalcState {
  if (!state.excluded.some((entry) => entry.issueId === issueId)) {
    return state;
  }
  return { ...state, excluded: state.excluded.filter((entry) => entry.issueId !== issueId) };
}

/** Takes every exclusion back, with its reason and note; added issues and the estimate stay. */
export function restoreAllAnalogs(state: RecalcState): RecalcState {
  return state.excluded.length === 0 ? state : { ...state, excluded: [] };
}

export function addForced(state: RecalcState, issueId: string): RecalcState {
  return state.forced.includes(issueId) ? state : { ...state, forced: [...state.forced, issueId] };
}

export function setEstimate(state: RecalcState, minutes: number | null): RecalcState {
  return state.userEstimateMinutes === minutes ? state : { ...state, userEstimateMinutes: minutes };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item) => b.includes(item));
}

function sameEntry(a: ExcludedEntry, b: ExcludedEntry): boolean {
  return a.issueId === b.issueId && a.reason === b.reason && a.note === b.note;
}

/** Equality that does not depend on the order of the lists. */
export function recalcStateEquals(a: RecalcState, b: RecalcState): boolean {
  return (
    a.userEstimateMinutes === b.userEstimateMinutes &&
    sameSet(a.forced, b.forced) &&
    a.excluded.length === b.excluded.length &&
    a.excluded.every((entry) => b.excluded.some((other) => sameEntry(entry, other)))
  );
}

/**
 * The state the server holds for a forecast. The analogs are not read: they show only a part of it
 * (none at all for a refusal).
 */
export function fromForecast(forecast: Forecast): RecalcState {
  return {
    excluded: forecast.userActions.excluded,
    forced: forecast.userActions.forced,
    userEstimateMinutes: forecast.input.userEstimateMinutes,
  };
}
