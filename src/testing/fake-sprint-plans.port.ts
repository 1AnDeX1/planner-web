import { SprintPlansPort } from '../app/application/sprints/sprint-plans.port';
import { AppError } from '../app/domain/common/app-error';
import {
  SprintCalculation,
  SprintPlan,
  SprintPlanListPage,
  SprintPlanState,
  SprintResult,
} from '../app/domain/sprints/sprint-plan';
import { sprintPlan, sprintResult } from './fixtures/sprint';

/**
 * Fake: plans kept in memory with the rules of the server a test relies on (a name is unique, a
 * missing plan is 404). It simulates nothing: every result is the fixture, with the tasks asked for.
 */
export class FakeSprintPlansPort extends SprintPlansPort {
  private readonly plans = new Map<string, SprintPlan>();
  private created = 0;

  readonly previews: SprintCalculation[] = [];

  constructor(initial: readonly SprintPlan[] = []) {
    super();
    initial.forEach((plan) => this.plans.set(plan.id, plan));
  }

  override async list(
    projectId: string,
    page: number,
    pageSize: number,
  ): Promise<SprintPlanListPage> {
    const own = [...this.plans.values()].filter((plan) => plan.projectId === projectId);
    return {
      page,
      pageSize,
      totalCount: own.length,
      items: own.slice((page - 1) * pageSize, page * pageSize).map((plan) => ({
        id: plan.id,
        name: plan.name,
        capacityMinutes: plan.capacityMinutes,
        confidence: plan.confidence,
        itemCount: plan.forecastIds.length,
        pFit: plan.result.pFit,
        recommendedCount: plan.result.recommendedCount,
        isStale: plan.isStale,
        updatedAt: plan.updatedAt,
      })),
    };
  }

  override async get(projectId: string, planId: string): Promise<SprintPlan> {
    return this.find(projectId, planId);
  }

  override async preview(
    _projectId: string,
    calculation: SprintCalculation,
  ): Promise<SprintResult> {
    this.previews.push(calculation);
    return sprintResult(calculation.forecastIds);
  }

  override async create(projectId: string, state: SprintPlanState): Promise<SprintPlan> {
    this.checkName(state.name, null);
    return this.store(projectId, `plan-new-${++this.created}`, state);
  }

  override async update(
    projectId: string,
    planId: string,
    state: SprintPlanState,
  ): Promise<SprintPlan> {
    this.find(projectId, planId);
    this.checkName(state.name, planId);
    return this.store(projectId, planId, state);
  }

  override async recompute(projectId: string, planId: string): Promise<SprintPlan> {
    const plan = { ...this.find(projectId, planId), isStale: false };
    this.plans.set(planId, plan);
    return plan;
  }

  override async delete(projectId: string, planId: string): Promise<void> {
    this.find(projectId, planId);
    this.plans.delete(planId);
  }

  private store(projectId: string, id: string, state: SprintPlanState): SprintPlan {
    const plan = sprintPlan({
      id,
      projectId,
      name: state.name,
      capacityMinutes: state.capacityMinutes,
      confidence: state.confidence,
      iterations: state.iterations ?? 10_000,
      forecastIds: state.forecastIds,
      result: sprintResult(state.forecastIds),
    });
    this.plans.set(id, plan);
    return plan;
  }

  private find(projectId: string, planId: string): SprintPlan {
    const plan = this.plans.get(planId);
    if (plan === undefined || plan.projectId !== projectId) {
      throw new AppError({ status: 404, code: 'sprint_plan.not_found' });
    }
    return plan;
  }

  private checkName(name: string, ownId: string | null): void {
    if ([...this.plans.values()].some((plan) => plan.name === name && plan.id !== ownId)) {
      throw new AppError({ status: 409, code: 'sprint_plan.name_taken' });
    }
  }
}
