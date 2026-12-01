import { AccuracyPoint } from '../feedback/accuracy';
import { CalibrationBucket } from './calibration-report';
import { formatRatio } from './ratio';

/** The edges of a bucket as a short label: `< 0,25`, `0,71–1,00`, `≥ 4,00`. */
export function bucketLabel(bucket: CalibrationBucket): string {
  if (bucket.from === null) {
    return bucket.to === null ? '' : `< ${formatRatio(bucket.to)}`;
  }
  if (bucket.to === null) {
    return `≥ ${formatRatio(bucket.from)}`;
  }
  return `${formatRatio(bucket.from)}–${formatRatio(bucket.to)}`;
}

/**
 * Where the ratio 1 ("actual equals P50") lies on an axis of equally wide buckets: the number of
 * buckets to the left of the one that starts at 1, or `null` when no bucket starts there.
 */
export function idealBoundary(buckets: readonly CalibrationBucket[]): number | null {
  const index = buckets.findIndex((bucket) => bucket.from === 1);
  return index < 0 ? null : index;
}

/** Whether the median says the tasks took longer than the forecast, shorter, or as forecast. */
export type Bias = 'longer' | 'shorter' | 'none';

/** Reads the median as it is shown (two decimals), so the words never contradict the number. */
export function biasOf(medianActualToP50: number): Bias {
  const shown = Math.round(medianActualToP50 * 100);
  return shown > 100 ? 'longer' : shown < 100 ? 'shorter' : 'none';
}

export interface AxisBounds {
  readonly min: number;
  readonly max: number;
}

/** Empty room on each side of the logarithmic axis, as a factor. */
const LOG_MARGIN = 1.2;

/**
 * One range for both axes of the "forecast against fact" chart (so the diagonal runs corner to
 * corner), covering every whisker and every fact. A logarithmic axis has no zero, so values that
 * are not positive are left out. Geometry only.
 */
export function logBounds(points: readonly AccuracyPoint[]): AxisBounds | null {
  const values = points
    .flatMap((point) => [point.p15Minutes, point.p85Minutes, point.actualMinutes])
    .filter((value) => value > 0);
  if (values.length === 0) {
    return null;
  }
  return {
    min: Math.min(...values) / LOG_MARGIN,
    max: Math.max(...values) * LOG_MARGIN,
  };
}
