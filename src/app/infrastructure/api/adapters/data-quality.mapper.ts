import { DataQuality, ReadinessLevel } from '../../../domain/projects/data-quality';
import { DataQualityDto } from '../generated/api';
import { oneOf, required } from './mapper-utils';

const LEVELS: readonly ReadinessLevel[] = ['red', 'yellow', 'green'];

/** What the report page shows; the groups by type and component are not part of it. */
export function mapDataQuality(dto: DataQualityDto): DataQuality {
  return {
    completedCount: dto.completedCount,
    eligibleCount: dto.eligibleCount,
    ineligible: dto.ineligible.map((item) => ({ reason: String(item.reason), count: item.count })),
    unconfirmedStatuses: dto.unconfirmedStatuses.map((item) => ({
      statusId: item.statusId,
      name: item.name,
      issueCount: item.issueCount,
    })),
    staleIssueCount: dto.staleIssueCount,
    readiness: {
      level: required(oneOf(dto.readiness.level, LEVELS)),
      eligibleCount: dto.readiness.eligibleCount,
      nMin: dto.readiness.nMin,
    },
  };
}
