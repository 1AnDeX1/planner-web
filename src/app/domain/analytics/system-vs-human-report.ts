import { AnalyticsStatus } from './analytics-status';

export interface SampleCounts {
  /** How many latest issues were looked at. */
  readonly sampleSize: number;
  /** Issues the system gave a forecast for. */
  readonly compared: number;
  readonly refused: number;
}

export interface ComparisonFigures {
  /** Median of |P50 - actual| / actual; may exceed 1. */
  readonly systemMedianRelativeError: number;
  /** Median of |original estimate - actual| / actual. */
  readonly humanMedianRelativeError: number;
  /** The share (0..1) of issues where P50 was closer than the estimate. */
  readonly systemCloserShare: number;
}

/**
 * The system's P50 against the original estimate on completed issues (team lead only). It is about
 * issues, never about people. A withheld answer has neither counts nor figures; one with too few
 * issues has the counts only.
 */
export interface SystemVsHumanReport {
  readonly status: AnalyticsStatus;
  readonly counts: SampleCounts | null;
  readonly figures: ComparisonFigures | null;
}
