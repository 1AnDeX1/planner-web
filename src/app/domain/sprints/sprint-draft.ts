import {
  DEFAULT_SPRINT_CONFIDENCE,
  MAX_PLAN_TASKS,
  SprintCalculation,
  SprintConfidence,
  SprintPlan,
} from './sprint-plan';

/** The plan as the user is editing it: it may still lack what saving needs. */
export interface SprintDraft {
  readonly name: string;
  /** `null` until a usable capacity is typed. */
  readonly capacityMinutes: number | null;
  readonly confidence: SprintConfidence;
  /** In the order of priority; also the tasks that take no part in the sum. */
  readonly forecastIds: readonly string[];
}

export const EMPTY_DRAFT: SprintDraft = {
  name: '',
  capacityMinutes: null,
  confidence: DEFAULT_SPRINT_CONFIDENCE,
  forecastIds: [],
};

export function draftOf(plan: SprintPlan): SprintDraft {
  return {
    name: plan.name,
    capacityMinutes: plan.capacityMinutes,
    confidence: plan.confidence,
    forecastIds: plan.forecastIds,
  };
}

function sameIds(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((id, index) => id === second[index]);
}

export function sameDraft(first: SprintDraft, second: SprintDraft): boolean {
  return (
    first.name === second.name &&
    first.capacityMinutes === second.capacityMinutes &&
    first.confidence === second.confidence &&
    sameIds(first.forecastIds, second.forecastIds)
  );
}

/** What can be calculated from the draft; `null` while there is no capacity or no task. */
export function calculationOf(
  draft: SprintDraft,
  iterations: number | null,
): SprintCalculation | null {
  if (draft.capacityMinutes === null || draft.forecastIds.length === 0) {
    return null;
  }
  return {
    capacityMinutes: draft.capacityMinutes,
    confidence: draft.confidence,
    iterations,
    forecastIds: draft.forecastIds,
  };
}

/** Equal keys mean equal numbers: the server is deterministic. */
export function calculationKey(calculation: SprintCalculation): string {
  return [
    calculation.capacityMinutes,
    calculation.confidence,
    calculation.iterations ?? '',
    calculation.forecastIds.join(','),
  ].join('|');
}

/** Adds tasks at the end: no task twice, never more than a plan holds. */
export function appendTasks(
  forecastIds: readonly string[],
  added: readonly string[],
): readonly string[] {
  const result = [...forecastIds];
  for (const id of added) {
    if (result.length < MAX_PLAN_TASKS && !result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

export function freeSlots(forecastIds: readonly string[]): number {
  return Math.max(0, MAX_PLAN_TASKS - forecastIds.length);
}

/**
 * Moves a task among the shown ones (`from` and `to` count only those). Tasks that are not shown
 * (they take no part in the sum) keep their places.
 */
export function moveShownTask(
  forecastIds: readonly string[],
  isShown: (id: string) => boolean,
  from: number,
  to: number,
): readonly string[] {
  const shown = forecastIds.filter(isShown);
  if (from === to || from < 0 || to < 0 || from >= shown.length || to >= shown.length) {
    return forecastIds;
  }
  const [moved] = shown.splice(from, 1);
  shown.splice(to, 0, moved);
  let next = 0;
  return forecastIds.map((id) => (isShown(id) ? shown[next++] : id));
}
