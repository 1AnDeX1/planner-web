import { ForecastListItem } from '../feedback/forecast-list-item';
import { Readiness } from '../projects/data-quality';
import { SyncSchedule } from '../projects/sync-schedule';

/** The caller's own forecasts of the project: counts as the API gave them. */
export interface OverviewForecasts {
  /** Refusals included. */
  readonly total: number;
  /** Forecasts with a range and a known actual time. */
  readonly withFact: number;
  /** Those of them whose actual time fell inside the range. */
  readonly withinRange: number;
  /** Linked, with no actual time yet. */
  readonly waitingForFact: number;
  /** The latest few, newest first. */
  readonly recent: readonly ForecastListItem[];
}

export interface OverviewPlan {
  readonly id: string;
  readonly name: string;
  readonly taskCount: number;
  readonly updatedAt: Date;
}

export interface OverviewType {
  readonly type: string;
  readonly eligibleCount: number;
  /** There is enough history of this type for a forecast. */
  readonly forecastable: boolean;
}

export interface OverviewCoverage {
  readonly typeCount: number;
  readonly forecastableTypeCount: number;
  readonly types: readonly OverviewType[];
}

/** The first page of a project (`GET /projects/{id}/overview`). */
export interface ProjectOverview {
  readonly projectId: string;
  readonly readiness: Readiness;
  /** At least one issue type has enough usable issues, so a forecast of it is possible. */
  readonly sufficient: boolean;
  readonly sync: SyncSchedule;
  readonly forecasts: OverviewForecasts;
  readonly sprintPlans: { readonly count: number; readonly latest: OverviewPlan | null };
  /** The API gives it to the team lead only. */
  readonly coverage: OverviewCoverage | null;
}

/** No import has ever succeeded: the project has nothing to forecast from yet. */
export function isNotImported(overview: ProjectOverview): boolean {
  return overview.sync.lastSuccessAt === null;
}
