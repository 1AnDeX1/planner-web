import { TrackerType } from '../../../domain/projects/connection';
import { CalendarSnapshot, ProjectCalendar } from '../../../domain/projects/calendar';
import { ReadinessLevel } from '../../../domain/projects/data-quality';
import { Project } from '../../../domain/projects/project';
import {
  ProjectStatus,
  RoleSource,
  StatusRole,
  TrackerCategory,
} from '../../../domain/projects/status-mapping';
import { ProjectDto, ProjectStatusDto, WorkCalendarDto } from '../generated/api';
import { oneOf, required } from './mapper-utils';

const TRACKER_TYPES: readonly TrackerType[] = ['jira', 'azureDevOps', 'fake'];
const LEVELS: readonly ReadinessLevel[] = ['red', 'yellow', 'green'];
const ROLES: readonly StatusRole[] = ['inWork', 'waiting', 'notCounted'];
const ROLE_SOURCES: readonly RoleSource[] = ['auto', 'confirmed'];
const CATEGORIES: readonly TrackerCategory[] = ['toDo', 'inProgress', 'done', 'unknown'];

/** Holidays stay strings (`yyyy-MM-dd`): a date without a time must not go through `Date`. */
export function mapCalendar(dto: WorkCalendarDto): ProjectCalendar {
  return {
    timeZone: dto.timeZone,
    workDays: [...dto.workDays],
    workHours: dto.workHours.map((item) => ({ from: item.from, to: item.to })),
    holidays: dto.holidays.map(String),
  };
}

export function mapCalendarSnapshot(dto: ProjectDto): CalendarSnapshot {
  return { calendar: mapCalendar(dto.workCalendar), workDayMinutes: dto.workDayMinutes };
}

export function mapProject(dto: ProjectDto): Project {
  return {
    id: dto.id,
    connectionId: dto.connectionId,
    name: dto.name,
    externalKey: dto.externalKey,
    trackerType: required(oneOf(dto.trackerType, TRACKER_TYPES)),
    workDayMinutes: dto.workDayMinutes,
    calendar: mapCalendar(dto.workCalendar),
    mappingVersion: dto.mappingVersion,
    readiness: {
      level: required(oneOf(dto.readiness.level, LEVELS)),
      eligibleCount: dto.readiness.eligibleCount,
      nMin: dto.readiness.nMin,
    },
  };
}

export function mapStatus(dto: ProjectStatusDto): ProjectStatus {
  const position: unknown = dto.position;
  return {
    id: dto.id,
    externalStatusId: dto.externalStatusId,
    name: dto.name,
    trackerCategory: oneOf(dto.trackerCategory, CATEGORIES) ?? 'unknown',
    role: required(oneOf(dto.role, ROLES)),
    roleSource: required(oneOf(dto.roleSource, ROLE_SOURCES)),
    suggestedRole: required(oneOf(dto.suggestedRole, ROLES)),
    inWorkflow: dto.inWorkflow === true,
    position: typeof position === 'number' ? position : null,
  };
}
