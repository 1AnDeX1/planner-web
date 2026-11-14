import { ExclusionReason, Forecast, WeightHint } from './forecast';

export interface ExcludedEntry {
  readonly issueId: string;
  readonly reason: ExclusionReason;
}

/**
 * The complete set of the user's actions on a forecast: what a recalculation is asked for. The API
 * takes the whole state, not a difference (see `contract/docs/forecasting.md`, "Recalculation").
 * Issues are identified by `issueId`, as the contract does; `key` is only for display.
 */
export interface RecalcState {
  readonly excluded: readonly ExcludedEntry[];
  /** Never holds `normal`: that is the absence of a hint. */
  readonly weightHints: Readonly<Record<string, WeightHint>>;
  /** Issues added by hand. An excluded issue stays excluded (exclusion wins over forcing). */
  readonly forced: readonly string[];
  readonly userEstimateMinutes: number | null;
}

export const EMPTY_RECALC_STATE: RecalcState = {
  excluded: [],
  weightHints: {},
  forced: [],
  userEstimateMinutes: null,
};

function has(record: Readonly<Record<string, unknown>>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/** Excludes an analog with a reason; excluding it again only changes the reason. */
export function excludeAnalog(
  state: RecalcState,
  issueId: string,
  reason: ExclusionReason,
): RecalcState {
  const others = state.excluded.filter((entry) => entry.issueId !== issueId);
  return { ...state, excluded: [...others, { issueId, reason }] };
}

export function restoreAnalog(state: RecalcState, issueId: string): RecalcState {
  if (!state.excluded.some((entry) => entry.issueId === issueId)) {
    return state;
  }
  return { ...state, excluded: state.excluded.filter((entry) => entry.issueId !== issueId) };
}

/** `normal` removes the entry: the API treats a missing hint as "normal". */
export function setHint(state: RecalcState, issueId: string, hint: WeightHint): RecalcState {
  const rest = Object.fromEntries(
    Object.entries(state.weightHints).filter(([key]) => key !== issueId),
  );
  return { ...state, weightHints: hint === 'normal' ? rest : { ...rest, [issueId]: hint } };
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

/** Equality that does not depend on the order of the lists. */
export function recalcStateEquals(a: RecalcState, b: RecalcState): boolean {
  if (a.userEstimateMinutes !== b.userEstimateMinutes || !sameSet(a.forced, b.forced)) {
    return false;
  }
  if (
    a.excluded.length !== b.excluded.length ||
    !a.excluded.every((entry) =>
      b.excluded.some((other) => other.issueId === entry.issueId && other.reason === entry.reason),
    )
  ) {
    return false;
  }
  const hintKeys = Object.keys(a.weightHints);
  return (
    hintKeys.length === Object.keys(b.weightHints).length &&
    hintKeys.every((key) => has(b.weightHints, key) && a.weightHints[key] === b.weightHints[key])
  );
}

/** The state a forecast already reflects: what is excluded, hinted or added in its analogs. */
export function fromForecast(forecast: Forecast): RecalcState {
  const excluded = forecast.analogs
    .filter((analog) => analog.excluded)
    .map((analog) => ({ issueId: analog.issueId, reason: analog.exclusionReason ?? 'other' }));
  const hints = forecast.analogs
    .filter((analog) => analog.hint !== 'normal')
    .map((analog): [string, WeightHint] => [analog.issueId, analog.hint]);
  return {
    excluded,
    weightHints: Object.fromEntries(hints),
    forced: forecast.analogs.filter((analog) => analog.addedManually).map((a) => a.issueId),
    userEstimateMinutes: forecast.input.userEstimateMinutes,
  };
}
