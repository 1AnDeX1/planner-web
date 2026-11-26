export type ReadinessLevel = 'red' | 'yellow' | 'green';

/** The readiness the API reports; the UI does not judge readiness itself. */
export interface Readiness {
  readonly level: ReadinessLevel;
  readonly eligibleCount: number;
  /** The minimum count of usable issues the project needs. */
  readonly nMin: number;
}

export interface IneligibleReasonCount {
  /** An API code (`noHistory`, ...); an unknown code is shown with a generic text. */
  readonly reason: string;
  readonly count: number;
}

/** Where the time of the completed issues comes from: a logged time, an estimate, or neither. */
export interface TargetSourceCount {
  readonly source: 'worklog' | 'estimate' | 'none';
  readonly completedCount: number;
  readonly eligibleCount: number;
}

/** What the data-quality report returns, limited to what the page shows. */
export interface DataQuality {
  readonly completedCount: number;
  readonly eligibleCount: number;
  readonly ineligible: readonly IneligibleReasonCount[];
  readonly targetSources: readonly TargetSourceCount[];
  readonly staleIssueCount: number;
  readonly readiness: Readiness;
}

const KNOWN_REASONS: readonly string[] = [
  'notCompleted',
  'noCompletedAt',
  'noTarget',
  'belowMinThreshold',
  'excludedResolution',
  'snapshotInconsistent',
];

/** `dataQuality.reason.<code>` for a known code, `unknown` otherwise. */
export function reasonKey(reason: string): string {
  return KNOWN_REASONS.includes(reason) ? reason : 'unknown';
}

/** Issues the report does not count as usable. */
export function ineligibleTotal(report: DataQuality): number {
  return report.ineligible.reduce((sum, item) => sum + item.count, 0);
}
