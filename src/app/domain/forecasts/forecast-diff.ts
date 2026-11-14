import { Confidence, Forecast, ForecastPrevious, ForecastRange, RiskLevel } from './forecast';

/**
 * The numbers of one revision, as far as they are known. `confidence` is `undefined` when it is
 * not known (the API's `previous` does not carry it), and `null` when the forecast had none.
 */
export interface ForecastSnapshot {
  readonly range: ForecastRange | null;
  readonly confidence: Confidence | null | undefined;
  readonly riskLevel: RiskLevel | null;
  readonly exceedProbability: number | null;
}

export function snapshotOf(forecast: Forecast): ForecastSnapshot {
  return {
    range: forecast.range,
    confidence: forecast.confidence,
    riskLevel: forecast.risk?.level ?? null,
    exceedProbability: forecast.risk?.exceedProbability ?? null,
  };
}

/** The API's `previous` plus the confidence the caller remembers for that revision, if it does. */
export function snapshotOfPrevious(
  previous: ForecastPrevious,
  confidence: Confidence | null | undefined,
): ForecastSnapshot {
  return {
    range: previous.range,
    confidence,
    riskLevel: previous.riskLevel,
    exceedProbability: previous.exceedProbability,
  };
}

export interface FieldChange<T> {
  readonly from: T | null | undefined;
  readonly to: T | null | undefined;
  readonly changed: boolean;
}

export interface ForecastDiff {
  readonly p15: FieldChange<number>;
  readonly p50: FieldChange<number>;
  readonly p85: FieldChange<number>;
  readonly confidence: FieldChange<Confidence>;
  readonly riskLevel: FieldChange<RiskLevel>;
  readonly exceedProbability: FieldChange<number>;
  readonly anyChanged: boolean;
}

function change<T>(
  from: T | null | undefined,
  to: T | null | undefined,
  same: (a: T, b: T) => boolean = (a, b) => a === b,
): FieldChange<T> {
  if (from === undefined || to === undefined) {
    // One side is not known: nothing can be said about a difference.
    return { from, to, changed: false };
  }
  if (from === null || to === null) {
    return { from, to, changed: from !== to };
  }
  return { from, to, changed: !same(from, to) };
}

/** Shown as a whole percent, so a change below that is not a change (0.9999999999999999 vs 1). */
function samePercent(a: number, b: number): boolean {
  return Math.round(a * 100) === Math.round(b * 100);
}

/**
 * Which numbers differ between two revisions ("was -> now"). It only lines the two up: nothing is
 * computed. Without a `previous` there is nothing to compare, hence `null`.
 */
export function diffForecasts(
  previous: ForecastSnapshot | null,
  current: ForecastSnapshot,
): ForecastDiff | null {
  if (previous === null) {
    return null;
  }
  const p15 = change(previous.range?.p15Minutes ?? null, current.range?.p15Minutes ?? null);
  const p50 = change(previous.range?.p50Minutes ?? null, current.range?.p50Minutes ?? null);
  const p85 = change(previous.range?.p85Minutes ?? null, current.range?.p85Minutes ?? null);
  const confidence = change(previous.confidence, current.confidence);
  const riskLevel = change(previous.riskLevel, current.riskLevel);
  const exceedProbability = change(
    previous.exceedProbability,
    current.exceedProbability,
    samePercent,
  );
  return {
    p15,
    p50,
    p85,
    confidence,
    riskLevel,
    exceedProbability,
    anyChanged: [p15, p50, p85, confidence, riskLevel, exceedProbability].some(
      (field) => field.changed,
    ),
  };
}
