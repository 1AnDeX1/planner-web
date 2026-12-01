import {
  SprintCalculation,
  SprintPlan,
  SprintPlanListPage,
  SprintPlanState,
  SprintResult,
} from '../../domain/sprints/sprint-plan';

/**
 * The user's own sprint plans of a project. Every method rejects with `AppError`: a plan that is
 * missing or someone else's is `sprint_plan.not_found`; `sprint_plan.no_forecastable_items` carries
 * the tasks and why they cannot take part (`extras.excluded`).
 */
export abstract class SprintPlansPort {
  abstract list(projectId: string, page: number, pageSize: number): Promise<SprintPlanListPage>;
  abstract get(projectId: string, planId: string): Promise<SprintPlan>;
  /** What a plan of these tasks would answer; nothing is saved. */
  abstract preview(projectId: string, calculation: SprintCalculation): Promise<SprintResult>;
  /** Rejects with `sprint_plan.name_taken` when the user has a plan of that name already. */
  abstract create(projectId: string, state: SprintPlanState): Promise<SprintPlan>;
  /** Replaces the whole state of the plan and calculates it again. */
  abstract update(projectId: string, planId: string, state: SprintPlanState): Promise<SprintPlan>;
  /** Calculates the stored plan again from its forecasts as they are now. */
  abstract recompute(projectId: string, planId: string): Promise<SprintPlan>;
  abstract delete(projectId: string, planId: string): Promise<void>;
}
