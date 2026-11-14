import { DurationFormat, formatDuration } from '../common/duration';
import { formatPercent } from '../common/percent';
import { ForecastRange } from './forecast';

/** The values of the plain-language sentence under the range bar. */
export interface SummaryParts {
  readonly coverage: string;
  readonly from: string;
  readonly to: string;
  readonly likely: string;
}

/**
 * "With a probability of about 70 % - from ... to ...; most likely - ...". The coverage is the one
 * the API reported, never a constant.
 */
export function buildSummary(
  range: ForecastRange,
  nominalCoverage: number,
  format: DurationFormat,
): SummaryParts {
  return {
    coverage: formatPercent(nominalCoverage),
    from: formatDuration(range.p15Minutes, format),
    to: formatDuration(range.p85Minutes, format),
    likely: formatDuration(range.p50Minutes, format),
  };
}
