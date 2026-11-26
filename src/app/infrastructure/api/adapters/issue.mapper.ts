import { TargetSource } from '../../../domain/forecasts/forecast';
import { IssueDetails, IssueSearchItem } from '../../../domain/forecasts/issue';
import { IssueDetailsDto, IssueSearchItemDto } from '../generated/api';
import { oneOf, required } from './mapper-utils';

const TARGET_SOURCES: readonly TargetSource[] = ['worklog', 'estimate'];

export function mapSearchItem(dto: IssueSearchItemDto): IssueSearchItem {
  return {
    issueId: dto.issueId,
    key: dto.key,
    title: dto.title,
    issueType: dto.issueType,
    completedAt: dto.completedAt,
    targetMinutes: dto.targetMinutes,
    targetSource: required(oneOf(dto.targetSource, TARGET_SOURCES)),
    url: dto.url,
  };
}

export function mapIssueDetails(dto: IssueDetailsDto): IssueDetails {
  return {
    issueId: dto.id,
    key: dto.key,
    title: dto.title,
    description: dto.description,
    descriptionTruncated: dto.descriptionTruncated,
    originalEstimateMinutes:
      typeof dto.originalEstimateMinutes === 'number' ? dto.originalEstimateMinutes : null,
    timeSpentMinutes: typeof dto.timeSpentMinutes === 'number' ? dto.timeSpentMinutes : null,
    targetMinutes: dto.targetMinutes,
    targetSource: required(oneOf(dto.targetSource, TARGET_SOURCES)),
    createdAt: dto.createdAt,
    completedAt: dto.completedAt,
    url: dto.url,
  };
}
