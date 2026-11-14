export type AccuracyStatus = 'notLinked' | 'insufficientData' | 'ok';

/**
 * The part of the profile that is about the user's forecasts. Every number can be `null` ("too few
 * samples"). The part about the user's estimates of tracker issues (`estimates` in the API) is
 * deliberately not modelled: F06 does not show it.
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

export interface AccuracyProfile {
  readonly projectId: string;
  /** Fewest samples below which the API shows no numbers; it is the API's, not ours. */
  readonly minSamples: number;
  readonly forecasts: ForecastAccuracy;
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
