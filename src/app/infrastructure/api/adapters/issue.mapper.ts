import {
  IssueDetails,
  IssueSearchItem,
  StatusInterval,
  StatusRole,
  calendarMinutesBetween,
} from '../../../domain/forecasts/issue';
import { IssueDetailsDto, IssueSearchItemDto, IssueTimelineItemDto } from '../generated/api';

const STATUS_ROLES: readonly StatusRole[] = ['inWork', 'waiting', 'notCounted'];

/** A role this client does not know is shown as the neutral one ("other"). */
function roleOf(value: unknown): StatusRole {
  return STATUS_ROLES.find((role) => role === value) ?? 'notCounted';
}

export function mapSearchItem(dto: IssueSearchItemDto): IssueSearchItem {
  return {
    issueId: dto.issueId,
    key: dto.key,
    title: dto.title,
    issueType: dto.issueType,
    completedAt: dto.completedAt,
    activeMinutes: dto.activeMinutes,
    url: dto.url,
  };
}

/**
 * The generator reads the nullable `endAt` as `undefined` when it is empty (the last status of an
 * issue has no end), and as a `Date` otherwise.
 */
function mapInterval(dto: IssueTimelineItemDto): StatusInterval {
  const endedAt: unknown = dto.endAt;
  const end = endedAt instanceof Date ? endedAt : null;
  return {
    statusName: dto.statusName,
    role: roleOf(dto.role),
    startedAt: dto.startAt,
    endedAt: end,
    calendarMinutes: calendarMinutesBetween(dto.startAt, end),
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
    activeMinutes: dto.activeMinutes,
    createdAt: dto.createdAt,
    completedAt: dto.completedAt,
    url: dto.url,
    timeline: dto.timeline.map(mapInterval),
  };
}
