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

export interface UnconfirmedStatus {
  readonly statusId: string;
  readonly name: string;
  readonly issueCount: number;
}

/** What the data-quality report returns, limited to what the page shows. */
export interface DataQuality {
  readonly completedCount: number;
  readonly eligibleCount: number;
  readonly ineligible: readonly IneligibleReasonCount[];
  readonly unconfirmedStatuses: readonly UnconfirmedStatus[];
  readonly staleIssueCount: number;
  readonly readiness: Readiness;
}

const KNOWN_REASONS: readonly string[] = [
  'notCompleted',
  'noHistory',
  'noInWorkTime',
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
