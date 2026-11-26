import { GroupStat, HiddenGroup } from './group-stat';

/** The numbers of one shown group (a month, or the overall figure). Any of them may be missing. */
export interface TrustFigures {
  readonly forecastCount: number | null;
  readonly authorCount: number | null;
  /** The share of facts inside the forecast range [P15, P85], 0..1. */
  readonly withinRangeShare: number | null;
  /** Median of actual / P50. */
  readonly medianActualToP50: number | null;
  /** Enough authors, but few forecasts: the numbers are shown and are only a rough guide. */
  readonly lowData: boolean;
}

export interface ShownTrustGroup extends GroupStat, TrustFigures {
  readonly hidden: false;
}

export type TrustGroup = ShownTrustGroup | HiddenGroup;

/** The backtest: how often the range held the real time on the latest completed issues. */
export interface HistoricalCoverage {
  readonly status: 'ok' | 'insufficientData';
  /** How many latest issues the backtest looked at. */
  readonly sampleSize: number;
  readonly evaluated: number;
  readonly refused: number;
  /** The share (0..1) of facts inside the range; 
ull with too little data. */
  readonly coverage: number | null;
  /** The share the range is meant to hold. */
  readonly nominal: number;
}

/**
 * "Can it be trusted": how often the real time fell into the range, by calendar month and overall.
 * The overall figure is made by the API of the shown months only, so a hidden month cannot be
 * found by subtraction; the two flags say so and must be explained wherever they are on.
 */
export interface TrustReport {
  /** The share of facts the range should hold, 0..1. */
  readonly nominalCoverage: number;
  readonly windowMonths: number;
  /** `null` when the API gave no figure at all for it. */
  readonly overall: TrustFigures | null;
  readonly groups: readonly TrustGroup[];
  readonly historicalCoverage: HistoricalCoverage;
  readonly overallExcludesHiddenGroups: boolean;
  /** How many groups were left out, as the API counts them (not the length of any list here). */
  readonly hiddenGroupCount: number;
}

/** The window has no forecast with a fact: no months, and nothing hidden either. */
export function isTrustEmpty(report: TrustReport): boolean {
  return report.groups.length === 0 && report.hiddenGroupCount === 0;
}

/** The windows the page offers, in calendar months (the API takes 1..24). */
export const TRUST_PERIOD_OPTIONS: readonly number[] = [3, 6, 12, 24];

export const TRUST_DEFAULT_MONTHS = 6;
