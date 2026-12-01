import { AnalyticsStatus } from './analytics-status';
import { GroupStat, HiddenGroup } from './group-stat';

/** One bucket of the histogram of actual / P50: `from <= ratio < to`; `null` is an open bound. */
export interface CalibrationBucket {
  readonly from: number | null;
  readonly to: number | null;
  readonly count: number;
}

export interface CalibrationFigures {
  readonly forecastCount: number | null;
  /** The share (0..1) of facts inside the range [P15, P85]. */
  readonly withinRangeShare: number | null;
  /** Median of actual / P50; above 1 the tasks took longer than forecast. */
  readonly medianActualToP50: number | null;
  readonly lowData: boolean;
}

/** How the actual times compare with the medians of the forecasts (any member may read it). */
export interface CalibrationReport {
  readonly status: AnalyticsStatus;
  /** The share the range is meant to hold, 0..1. */
  readonly nominalCoverage: number;
  /** `null` unless the status is `ok`: a withheld or an empty page has no number at all. */
  readonly figures: CalibrationFigures | null;
  /** In the order of the API, from the smallest ratio; empty unless the status is `ok`. */
  readonly buckets: readonly CalibrationBucket[];
  readonly excludesHiddenGroups: boolean;
  /** How many months were left out, as the API counts them. */
  readonly hiddenMonthCount: number;
}

export interface ShownTypeAccuracy extends GroupStat {
  readonly hidden: false;
  readonly lowData: boolean;
  readonly forecastCount: number | null;
  readonly withinRangeShare: number | null;
  readonly medianActualToP50: number | null;
}

export type TypeAccuracy = ShownTypeAccuracy | HiddenGroup;

/** The hits of the range by issue type. There is no total, and none is made here. */
export interface TypeAccuracyReport {
  readonly status: AnalyticsStatus;
  readonly nominalCoverage: number;
  readonly types: readonly TypeAccuracy[];
  readonly excludesHiddenMonths: boolean;
  readonly hiddenMonthCount: number;
}

export function isTypeAccuracyEmpty(report: TypeAccuracyReport): boolean {
  return report.status === 'noData' || (report.status !== 'hidden' && report.types.length === 0);
}
