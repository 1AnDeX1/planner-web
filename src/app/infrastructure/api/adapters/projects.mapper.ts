import { TrackerType } from '../../../domain/projects/connection';
import { ReadinessLevel } from '../../../domain/projects/data-quality';
import { Project } from '../../../domain/projects/project';
import { ProjectDto } from '../generated/api';
import { oneOf, required } from './mapper-utils';

const TRACKER_TYPES: readonly TrackerType[] = ['jira', 'azureDevOps', 'fake'];
const LEVELS: readonly ReadinessLevel[] = ['red', 'yellow', 'green'];
export function mapProject(dto: ProjectDto): Project {
  return {
    id: dto.id,
    connectionId: dto.connectionId,
    name: dto.name,
    externalKey: dto.externalKey,
    trackerType: required(oneOf(dto.trackerType, TRACKER_TYPES)),
    workDayMinutes: dto.workDayMinutes,
    readiness: {
      level: required(oneOf(dto.readiness.level, LEVELS)),
      eligibleCount: dto.readiness.eligibleCount,
      nMin: dto.readiness.nMin,
    },
  };
}
