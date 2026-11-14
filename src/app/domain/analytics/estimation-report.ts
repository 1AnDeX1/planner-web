import { GroupStat, HiddenGroup } from './group-stat';

export type EstimationGroupBy = 'type' | 'component';

export const ESTIMATION_GROUP_BY: readonly EstimationGroupBy[] = ['type', 'component'];

export interface ShownEstimationGroup extends GroupStat {
  readonly hidden: false;
  readonly lowData: boolean;
  readonly issueCount: number | null;
  readonly personCount: number | null;
  /** Median of actual / estimate. */
  readonly medianActualToEstimate: number | null;
  /** The share of issues whose actual time is within the factor of the estimate, 0..1. */
  readonly withinFactorShare: number | null;
}

export type EstimationGroup = ShownEstimationGroup | HiddenGroup;

/**
 * How the team's estimates compare with the actual times, by issue type or by component. The API
 * gives the groups and no total (so nothing can be subtracted to find a hidden group), and neither
 * does this model.
 */
export interface EstimationReport {
  readonly groupBy: EstimationGroupBy;
  /** "Close to the estimate" means within this factor, e.g. 1.5. */
  readonly factor: number;
  readonly groups: readonly EstimationGroup[];
}

export function isEstimationEmpty(report: EstimationReport): boolean {
  return report.groups.length === 0;
}
