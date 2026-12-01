import { AbstainReason, Confidence } from '../forecasts/forecast';

/**
 * A sprint plan: the user's own forecasts in the order of priority, a capacity and a level of
 * confidence. Every number of a result comes from the API; nothing here adds or simulates times.
 */

/** The most tasks one plan holds (the contract: 1 to 50 forecasts). */
export const MAX_PLAN_TASKS = 50;
/** The longest name of a plan (the contract). */
export const PLAN_NAME_MAX = 200;

/** The levels of confidence the contract allows. */
export const SPRINT_CONFIDENCES = [0.5, 0.7, 0.85, 0.95] as const;
export type SprintConfidence = (typeof SPRINT_CONFIDENCES)[number];
export const DEFAULT_SPRINT_CONFIDENCE: SprintConfidence = 0.85;

/** The value if the contract allows it as a level of confidence, else `null`. */
export function asSprintConfidence(value: number): SprintConfidence | null {
  return SPRINT_CONFIDENCES.find((item) => item === value) ?? null;
}

/**
 * Why a task takes no part in the sum: its forecast is a refusal, or it was saved without the
 * sample the sum is simulated from (a forecast made before sprint plans existed).
 */
export type SprintExclusionReason = 'refused' | 'sampleUnavailable';

export interface SprintExcluded {
  readonly forecastId: string;
  /** 1-based place among all forecasts of the plan. */
  readonly position: number;
  readonly reason: SprintExclusionReason;
  /** Why the forecast is a refusal; `null` for the other reason. */
  readonly abstainReason: AbstainReason | null;
}

const ABSTAIN_REASONS: readonly AbstainReason[] = [
  'noHistory',
  'noSimilar',
  'tooFewIssues',
  'spreadTooLarge',
];

/**
 * An entry of the member `excluded` of a problem answer; `null` when it is not one this client
 * understands.
 */
export function asSprintExcluded(value: unknown): SprintExcluded | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const entry = value as Record<string, unknown>;
  const { forecastId, position, reason } = entry;
  if (
    typeof forecastId !== 'string' ||
    typeof position !== 'number' ||
    (reason !== 'refused' && reason !== 'sampleUnavailable')
  ) {
    return null;
  }
  const abstainReason = ABSTAIN_REASONS.find((item) => item === entry['abstainReason']) ?? null;
  return { forecastId, position, reason, abstainReason };
}

/** One task of the sum, with its own numbers. */
export interface SprintItem {
  readonly forecastId: string;
  readonly position: number;
  readonly p15Minutes: number;
  readonly p50Minutes: number;
  readonly p85Minutes: number;
  /** 0..1: how much of the uncertainty of the sum the task brings. */
  readonly varianceShare: number;
  readonly confidence: Confidence | null;
  readonly userEstimateMinutes: number | null;
}

/** The chance of fitting when only the first `count` tasks of the sum are taken. */
export interface SprintPrefix {
  readonly forecastId: string;
  readonly count: number;
  readonly pFit: number;
}

/** A point of the distribution of the sum: the share of outcomes within `minutes`. */
export interface SprintDistributionPoint {
  readonly minutes: number;
  readonly probability: number;
}

export interface SprintResult {
  readonly p15Minutes: number;
  readonly p50Minutes: number;
  readonly p85Minutes: number;
  /** 0..1: the chance that all tasks of the sum fit the capacity. */
  readonly pFit: number;
  /** How many tasks from the top reach the confidence of the plan; 0 when not even the first does. */
  readonly recommendedCount: number;
  /** The user's estimates added up over the tasks that have one; `null` when none has. */
  readonly humanEstimateSumMinutes: number | null;
  readonly itemsWithHumanEstimate: number;
  readonly prefixes: readonly SprintPrefix[];
  /** The tasks that take part, in the order of priority. */
  readonly items: readonly SprintItem[];
  readonly excluded: readonly SprintExcluded[];
  readonly distribution: readonly SprintDistributionPoint[];
}

export interface SprintPlan {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly capacityMinutes: number;
  readonly confidence: SprintConfidence;
  /** Kept as the server gave it and sent back: the interface does not change it. */
  readonly iterations: number;
  readonly forecastIds: readonly string[];
  /** The forecasts have changed since the result was computed. */
  readonly isStale: boolean;
  readonly updatedAt: Date;
  readonly computedAt: Date;
  readonly result: SprintResult;
}

export interface SprintPlanListItem {
  readonly id: string;
  readonly name: string;
  readonly capacityMinutes: number;
  readonly confidence: number;
  readonly itemCount: number;
  readonly pFit: number;
  readonly recommendedCount: number;
  readonly isStale: boolean;
  readonly updatedAt: Date;
}

export interface SprintPlanListPage {
  readonly items: readonly SprintPlanListItem[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}

/** What a preview is asked for: everything the numbers depend on, the name excluded. */
export interface SprintCalculation {
  readonly capacityMinutes: number;
  readonly confidence: SprintConfidence;
  /** `null`: the server's default. */
  readonly iterations: number | null;
  readonly forecastIds: readonly string[];
}

/** The complete state of a plan that is saved. */
export interface SprintPlanState extends SprintCalculation {
  readonly name: string;
}

/**
 * The user's estimates are set against the sum only when most tasks of the sum have one; with fewer,
 * the two numbers would describe different sets of tasks.
 */
export function hasEstimatesForMost(result: SprintResult): boolean {
  return result.itemsWithHumanEstimate * 2 > result.items.length;
}

/** The point of the curve of prefixes for the recommended tasks; `null` when none is recommended. */
export function recommendedPrefix(result: SprintResult): SprintPrefix | null {
  return result.prefixes.find((prefix) => prefix.count === result.recommendedCount) ?? null;
}
