import { SprintPlan, SprintResult } from '../../app/domain/sprints/sprint-plan';
import { PROJECT_ID } from './forecast';

/** A result whose tasks are the given forecasts, in their order. */
export function sprintResult(
  forecastIds: readonly string[] = ['forecast-1', 'forecast-2'],
  overrides: Partial<SprintResult> = {},
): SprintResult {
  return {
    p15Minutes: 960,
    p50Minutes: 1440,
    p85Minutes: 2400,
    pFit: 0.9,
    recommendedCount: forecastIds.length,
    humanEstimateSumMinutes: null,
    itemsWithHumanEstimate: 0,
    prefixes: forecastIds.map((forecastId, index) => ({
      forecastId,
      count: index + 1,
      pFit: 0.95 - index * 0.1,
    })),
    items: forecastIds.map((forecastId, index) => ({
      forecastId,
      position: index + 1,
      p15Minutes: 240,
      p50Minutes: 480,
      p85Minutes: 960,
      varianceShare: 1 / forecastIds.length,
      confidence: 'medium' as const,
      userEstimateMinutes: null,
    })),
    excluded: [],
    distribution: [
      { minutes: 960, probability: 0.15 },
      { minutes: 2400, probability: 0.85 },
    ],
    ...overrides,
  };
}

export function sprintPlan(overrides: Partial<SprintPlan> = {}): SprintPlan {
  const forecastIds = overrides.forecastIds ?? ['forecast-1', 'forecast-2'];
  return {
    id: 'plan-1',
    projectId: PROJECT_ID,
    name: 'Sprint 1',
    capacityMinutes: 4800,
    confidence: 0.85,
    iterations: 10_000,
    forecastIds,
    isStale: false,
    updatedAt: new Date('2026-11-28T10:00:00Z'),
    computedAt: new Date('2026-11-28T10:00:00Z'),
    result: sprintResult(forecastIds),
    ...overrides,
  };
}
