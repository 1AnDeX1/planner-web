import { AbstainReason, Confidence } from '../../../domain/forecasts/forecast';
import {
  SprintDistributionPoint,
  SprintExcluded,
  SprintExclusionReason,
  SprintItem,
  SprintPlan,
  SprintPlanListItem,
  SprintPlanListPage,
  SprintResult,
  asSprintConfidence,
} from '../../../domain/sprints/sprint-plan';
import {
  PagedResultOfSprintPlanListItemDto,
  SprintExcludedDto,
  SprintItemDto,
  SprintPlanDto,
  SprintPlanListItemDto,
  SprintPlanResultDto,
} from '../generated/api';
import { oneOf, required, toDateOrNull } from './mapper-utils';

const EXCLUSION_REASONS: readonly SprintExclusionReason[] = ['refused', 'sampleUnavailable'];
const ABSTAIN_REASONS: readonly AbstainReason[] = [
  'noHistory',
  'noSimilar',
  'tooFewIssues',
  'spreadTooLarge',
];
const CONFIDENCES: readonly Confidence[] = ['low', 'medium', 'high'];

/** A nullable number: the generated types say `undefined`, a JSON `null` is copied as it is. */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

function mapItem(dto: SprintItemDto): SprintItem {
  return {
    forecastId: dto.forecastId,
    position: dto.position,
    p15Minutes: dto.p15Minutes,
    p50Minutes: dto.p50Minutes,
    p85Minutes: dto.p85Minutes,
    varianceShare: dto.varianceShare,
    confidence: oneOf(dto.confidence, CONFIDENCES),
    userEstimateMinutes: numberOrNull(dto.userEstimateMinutes),
  };
}

function mapExcluded(dto: SprintExcludedDto): SprintExcluded {
  return {
    forecastId: dto.forecastId,
    position: dto.position,
    reason: required(oneOf(dto.reason, EXCLUSION_REASONS)),
    abstainReason: oneOf(dto.abstainReason, ABSTAIN_REASONS),
  };
}

function mapPoint(dto: { minutes: number; probability: number }): SprintDistributionPoint {
  return { minutes: dto.minutes, probability: dto.probability };
}

/** Copies what the API returned; computes nothing. */
export function mapSprintResult(dto: SprintPlanResultDto): SprintResult {
  return {
    p15Minutes: dto.p15Minutes,
    p50Minutes: dto.p50Minutes,
    p85Minutes: dto.p85Minutes,
    pFit: dto.pFit,
    recommendedCount: dto.recommendedCount,
    humanEstimateSumMinutes: numberOrNull(dto.humanEstimateSumMinutes),
    itemsWithHumanEstimate: dto.itemsWithHumanEstimate,
    prefixes: dto.pFitPrefix.map((item) => ({
      forecastId: item.forecastId,
      count: item.count,
      pFit: item.pFit,
    })),
    items: dto.items.map(mapItem),
    excluded: dto.excluded.map(mapExcluded),
    distribution: dto.distribution.map(mapPoint),
  };
}

export function mapSprintPlan(dto: SprintPlanDto): SprintPlan {
  return {
    id: dto.id,
    projectId: dto.projectId,
    name: dto.name,
    capacityMinutes: dto.capacityMinutes,
    confidence: required(asSprintConfidence(dto.confidence)),
    iterations: dto.iterations,
    forecastIds: [...dto.forecastIds],
    isStale: dto.isStale === true,
    updatedAt: required(toDateOrNull(dto.updatedAt)),
    computedAt: required(toDateOrNull(dto.computedAt)),
    result: mapSprintResult(dto.result),
  };
}

function mapListItem(dto: SprintPlanListItemDto): SprintPlanListItem {
  return {
    id: dto.id,
    name: dto.name,
    capacityMinutes: dto.capacityMinutes,
    confidence: dto.confidence,
    itemCount: dto.itemCount,
    pFit: dto.pFit,
    recommendedCount: dto.recommendedCount,
    isStale: dto.isStale === true,
    updatedAt: required(toDateOrNull(dto.updatedAt)),
  };
}

export function mapSprintPlanList(dto: PagedResultOfSprintPlanListItemDto): SprintPlanListPage {
  return {
    items: dto.items.map(mapListItem),
    page: dto.page,
    pageSize: dto.pageSize,
    totalCount: dto.totalCount,
  };
}
