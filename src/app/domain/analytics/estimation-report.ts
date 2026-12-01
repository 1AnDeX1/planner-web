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
  /** The share of issues whose actual time exceeded the estimate, 0..1. */
  readonly overrunShare: number | null;
  /** The team often takes longer than estimated in this group (the API's verdict). */
  readonly systematicUnderestimation: boolean;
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
  /** The same verdict for the whole team; 
ull when the team is too small to say. */
  readonly systematicUnderestimation: boolean | null;
}

export function isEstimationEmpty(report: EstimationReport): boolean {
  return report.groups.length === 0;
}
