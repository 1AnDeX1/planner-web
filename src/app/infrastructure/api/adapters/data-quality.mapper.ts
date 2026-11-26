import {
  DataQuality,
  ReadinessLevel,
  TargetSourceCount,
} from '../../../domain/projects/data-quality';
import { DataQualityDto } from '../generated/api';
import { oneOf, required } from './mapper-utils';

const LEVELS: readonly ReadinessLevel[] = ['red', 'yellow', 'green'];
const SOURCES: readonly TargetSourceCount['source'][] = ['worklog', 'estimate', 'none'];

/** What the report page shows; the groups by type and component are not part of it. */
export function mapDataQuality(dto: DataQualityDto): DataQuality {
  return {
    completedCount: dto.completedCount,
    eligibleCount: dto.eligibleCount,
    ineligible: dto.ineligible.map((item) => ({ reason: String(item.reason), count: item.count })),
    targetSources: dto.targetSources.map((item) => ({
      source: required(oneOf(item.source, SOURCES)),
      completedCount: item.completedCount,
      eligibleCount: item.eligibleCount,
    })),
    staleIssueCount: dto.staleIssueCount,
    readiness: {
      level: required(oneOf(dto.readiness.level, LEVELS)),
      eligibleCount: dto.readiness.eligibleCount,
      nMin: dto.readiness.nMin,
    },
  };
}
