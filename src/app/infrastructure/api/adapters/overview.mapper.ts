import { OverviewPlan, ProjectOverview } from '../../../domain/overview/overview';
import { ReadinessLevel } from '../../../domain/projects/data-quality';
import { OverviewSprintPlanDto, ProjectOverviewDto } from '../generated/api';
import { mapForecastListItem } from './feedback.mapper';
import { oneOf, required, toDateOrNull } from './mapper-utils';
import { mapSyncSchedule } from './sync-schedule.mapper';

const LEVELS: readonly ReadinessLevel[] = ['red', 'yellow', 'green'];

function mapPlan(dto: OverviewSprintPlanDto): OverviewPlan {
  return {
    id: dto.id,
    name: dto.name,
    taskCount: dto.taskCount,
    updatedAt: required(toDateOrNull(dto.updatedAt)),
  };
}

export function mapProjectOverview(dto: ProjectOverviewDto): ProjectOverview {
  const { forecasts, sprintPlans, coverage } = dto;
  return {
    projectId: dto.projectId,
    readiness: {
      level: required(oneOf(dto.data.readiness.level, LEVELS)),
      eligibleCount: dto.data.readiness.eligibleCount,
      nMin: dto.data.readiness.nMin,
    },
    sufficient: dto.data.sufficient,
    sync: mapSyncSchedule(dto.sync),
    forecasts: {
      total: forecasts.total,
      withFact: forecasts.withFact,
      withinRange: forecasts.withinRange,
      waitingForFact: forecasts.waitingForFact,
      recent: forecasts.recent.map(mapForecastListItem),
    },
    sprintPlans: {
      count: sprintPlans.count,
      latest: sprintPlans.latest ? mapPlan(sprintPlans.latest) : null,
    },
    coverage: coverage
      ? {
          typeCount: coverage.typeCount,
          forecastableTypeCount: coverage.forecastableTypeCount,
          types: coverage.types.map((item) => ({
            type: item.type,
            eligibleCount: item.eligibleCount,
            forecastable: item.forecastable,
          })),
        }
      : null,
  };
}
