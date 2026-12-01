import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SprintPlansPort } from '../../../application/sprints/sprint-plans.port';
import {
  SprintCalculation,
  SprintPlan,
  SprintPlanListPage,
  SprintPlanState,
  SprintResult,
} from '../../../domain/sprints/sprint-plan';
import {
  PreviewSprintPlanRequest,
  SaveSprintPlanRequest,
  SprintPlansClient,
} from '../generated/api';
import { mapSprintPlan, mapSprintPlanList, mapSprintResult } from './sprint.mapper';

/** The body of a preview; saving adds the name. An absent number of iterations is left out. */
function calculationBody(calculation: SprintCalculation) {
  return {
    capacityMinutes: calculation.capacityMinutes,
    confidence: calculation.confidence,
    iterations: calculation.iterations ?? undefined,
    forecastIds: [...calculation.forecastIds],
  };
}

@Injectable()
export class SprintPlansAdapter extends SprintPlansPort {
  private readonly client = inject(SprintPlansClient);

  override async list(
    projectId: string,
    page: number,
    pageSize: number,
  ): Promise<SprintPlanListPage> {
    return mapSprintPlanList(
      await firstValueFrom(this.client.listSprintPlans(projectId, page, pageSize)),
    );
  }

  override async get(projectId: string, planId: string): Promise<SprintPlan> {
    return mapSprintPlan(await firstValueFrom(this.client.getSprintPlan(projectId, planId)));
  }

  override async preview(projectId: string, calculation: SprintCalculation): Promise<SprintResult> {
    const body = PreviewSprintPlanRequest.fromJS(calculationBody(calculation));
    const answer = await firstValueFrom(this.client.previewSprintPlan(projectId, body));
    return mapSprintResult(answer.result);
  }

  override async create(projectId: string, state: SprintPlanState): Promise<SprintPlan> {
    const body = SaveSprintPlanRequest.fromJS({ name: state.name, ...calculationBody(state) });
    return mapSprintPlan(await firstValueFrom(this.client.createSprintPlan(projectId, body)));
  }

  override async update(
    projectId: string,
    planId: string,
    state: SprintPlanState,
  ): Promise<SprintPlan> {
    const body = SaveSprintPlanRequest.fromJS({ name: state.name, ...calculationBody(state) });
    return mapSprintPlan(
      await firstValueFrom(this.client.updateSprintPlan(projectId, planId, body)),
    );
  }

  override async recompute(projectId: string, planId: string): Promise<SprintPlan> {
    return mapSprintPlan(await firstValueFrom(this.client.recomputeSprintPlan(projectId, planId)));
  }

  override async delete(projectId: string, planId: string): Promise<void> {
    // `defaultValue`: a 204 has no body, the stream may emit nothing but completion.
    await firstValueFrom(this.client.deleteSprintPlan(projectId, planId), {
      defaultValue: undefined,
    });
  }
}
