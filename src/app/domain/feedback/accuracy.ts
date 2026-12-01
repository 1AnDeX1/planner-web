export type AccuracyStatus = 'notLinked' | 'insufficientData' | 'ok';

/**
 * The part of the profile that is about the user's forecasts. Every number can be `null` ("too few
 * samples").
 */
export interface ForecastAccuracy {
  readonly status: AccuracyStatus;
  /** Forecasts of the user with a known actual time. */
  readonly count: number | null;
  /** Share (0..1) of those whose actual time fell inside P15..P85, as the API worked it out. */
  readonly withinRangeShare: number | null;
  /** The share the range is meant to hold (0.7), a constant of the engine. */
  readonly nominalCoverage: number;
}

/**
 * The part about the user's own estimates of tracker issues that have a logged time. Every number
 * can be `null` (too few samples); none is worked out here.
 */
export interface EstimateAccuracy {
  readonly status: AccuracyStatus;
  readonly issueCount: number | null;
  /** The typical ratio of the logged time to the estimate (median); 1 means they agree. */
  readonly medianActualToEstimate: number | null;
  /** The share (0..1) of issues whose logged time exceeded the estimate. */
  readonly overrunShare: number | null;
  /** The share (0..1) of issues within `factor` of the estimate. */
  readonly withinFactorShare: number | null;
}

/** One of the user's forecasts with a known actual time, for the calibration chart. */
export interface AccuracyPoint {
  readonly p15Minutes: number;
  readonly p50Minutes: number;
  readonly p85Minutes: number;
  readonly actualMinutes: number;
}

export interface AccuracyProfile {
  readonly projectId: string;
  /** Fewest samples below which the API shows no numbers; it is the API's, not ours. */
  readonly minSamples: number;
  /** The factor of `withinFactorShare` (for example 1.5), as the API gave it. */
  readonly factor: number;
  readonly forecasts: ForecastAccuracy;
  readonly estimates: EstimateAccuracy;
  /** The oldest first; empty while the forecasts part has too few samples. */
  readonly points: readonly AccuracyPoint[];
}

/** The estimates part has nothing to show; the section then has no figure of it at all. */
export function isEstimatesInsufficient(profile: AccuracyProfile): boolean {
  const { status, issueCount, medianActualToEstimate, overrunShare } = profile.estimates;
  return (
    status !== 'ok' ||
    issueCount === null ||
    medianActualToEstimate === null ||
    overrunShare === null ||
    issueCount < profile.minSamples
  );
}

/**
 * There is nothing to show: the API said so (a status other than `ok`), a number is missing, or
 * there are fewer samples than the API's own minimum. No threshold is made up here.
 */
export function isInsufficient(profile: AccuracyProfile): boolean {
  const { status, count, withinRangeShare } = profile.forecasts;
  return (
    status !== 'ok' || count === null || withinRangeShare === null || count < profile.minSamples
  );
}
