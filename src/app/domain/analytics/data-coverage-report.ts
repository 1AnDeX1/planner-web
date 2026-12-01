import { AbstainReason } from '../forecasts/forecast';
import { AnalyticsStatus } from './analytics-status';

/**
 * The target time of the usable issues of a type: withheld (too few people), absent (no usable
 * issue) or the median and the quartiles. A withheld one has no number field at all.
 */
export type TimeSpread =
  | { readonly kind: 'hidden' }
  | { readonly kind: 'none' }
  | {
      readonly kind: 'shown';
      readonly medianMinutes: number;
      readonly lowerQuartileMinutes: number;
      readonly upperQuartileMinutes: number;
      readonly interquartileRangeMinutes: number;
    };

export interface RefusalShare {
  readonly reason: AbstainReason;
  /** The share (0..1) of all forecasts of the type refused for this reason. */
  readonly share: number;
}

/** How often the forecasts of a type were refused: withheld, none made, or the shares. */
export type TypeRefusals =
  | { readonly kind: 'hidden' }
  | { readonly kind: 'none' }
  | {
      readonly kind: 'shown';
      readonly forecastCount: number;
      readonly refusedShare: number;
      readonly reasons: readonly RefusalShare[];
    };

export interface TypeCoverage {
  readonly type: string;
  /** Shown to a team lead whatever the group (every member sees it in the forecast form). */
  readonly eligibleCount: number;
  readonly time: TimeSpread;
  readonly refusals: TypeRefusals;
}

/** Which types have enough history and how often their forecasts are refused (team lead only). */
export interface DataCoverageReport {
  readonly status: AnalyticsStatus;
  readonly types: readonly TypeCoverage[];
}

export function isDataCoverageEmpty(report: DataCoverageReport): boolean {
  return report.status === 'noData' || (report.status !== 'hidden' && report.types.length === 0);
}
