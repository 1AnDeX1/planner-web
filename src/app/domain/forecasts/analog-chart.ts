import { DurationUnit } from '../common/duration';
import { maxWeight, weightShare } from './analog';
import { Analog } from './forecast';

/** One point of the analogs chart: when it was completed and how long the work really took. */
export interface ChartPoint {
  readonly issueId: string;
  readonly key: string;
  readonly similarity: number;
  readonly completedAt: number;
  readonly activeMinutes: number;
  /** Active time in the unit shown on the axis. */
  readonly value: number;
  /** Weight against the widest one, 0..1: the size of the point. */
  readonly weightShare: number;
  readonly excluded: boolean;
}

/** Minutes in the unit of the chart axis, rounded to 0.1. Unit conversion only. */
export function chartValue(minutes: number, unit: DurationUnit, workdayMinutes: number): number {
  const divisor = unit === 'days' && workdayMinutes > 0 ? workdayMinutes : 60;
  return Math.round((minutes / divisor) * 10) / 10;
}

export function buildChartPoints(
  analogs: readonly Analog[],
  unit: DurationUnit,
  workdayMinutes: number,
): ChartPoint[] {
  const widest = maxWeight(analogs);
  return analogs.map((analog) => ({
    issueId: analog.issueId,
    key: analog.key,
    similarity: analog.similarity,
    completedAt: analog.completedAt.getTime(),
    activeMinutes: analog.activeMinutes,
    value: chartValue(analog.activeMinutes, unit, workdayMinutes),
    weightShare: weightShare(analog.weight, widest),
    excluded: analog.excluded,
  }));
}
