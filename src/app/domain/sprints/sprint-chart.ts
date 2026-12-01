import { DurationUnit } from '../common/duration';
import { SprintDistributionPoint } from './sprint-plan';

/** Geometry of the charts of a plan: units of an axis and its ends. No statistics. */

/** Minutes in the unit the axis is drawn in (hours, or working days). */
export function toAxisValue(minutes: number, unit: DurationUnit, workdayMinutes: number): number {
  return minutes / (unit === 'days' && workdayMinutes > 0 ? workdayMinutes : 60);
}

export interface AxisBounds {
  readonly min: number;
  readonly max: number;
}

const MARGIN = 0.04;

/**
 * The ends of the capacity axis, in minutes: they hold every point of the distribution and the
 * current capacity, with a small margin. `null` without points.
 */
export function capacityAxis(
  points: readonly SprintDistributionPoint[],
  capacityMinutes: number,
): AxisBounds | null {
  if (points.length === 0) {
    return null;
  }
  const values = [...points.map((point) => point.minutes), capacityMinutes];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const margin = Math.max(1, (high - low || high) * MARGIN);
  return { min: Math.max(0, low - margin), max: high + margin };
}
