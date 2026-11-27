import {
  AuthMode,
  Connection,
  ConnectionStatus,
  ConnectionTest,
  TrackerType,
} from '../../../domain/projects/connection';
import { TrackerProject } from '../../../domain/projects/tracker-project';
import { ConnectionDto, ConnectionProjectDto, ConnectionTestResult } from '../generated/api';
import { oneOf, required, toDateOrNull } from './mapper-utils';

const TRACKER_TYPES: readonly TrackerType[] = ['jira', 'azureDevOps', 'fake'];
const AUTH_MODES: readonly AuthMode[] = ['apiToken', 'oAuth', 'pat', 'none'];
const STATUSES: readonly ConnectionStatus[] = ['active', 'invalid', 'revoked'];

/**
 * Picks the known fields only. The generated class copies every property of the answer, so a
 * field that looks like a secret would be on the DTO; it is not copied into the model.
 */
export function mapConnection(dto: ConnectionDto): Connection {
  return {
    id: dto.id,
    trackerType: required(oneOf(dto.trackerType, TRACKER_TYPES)),
    displayName: dto.displayName,
    baseUrl: dto.baseUrl,
    authMode: required(oneOf(dto.authMode, AUTH_MODES)),
    status: required(oneOf(dto.status, STATUSES)),
    hasCredentials: dto.hasCredentials === true,
    lastCheckedAt: toDateOrNull(dto.lastCheckedAt),
    createdAt: dto.createdAt,
    allowIssueCreation: dto.allowIssueCreation === true,
    canCreateIssues: dto.canCreateIssues === true,
  };
}

export function mapConnectionTest(dto: ConnectionTestResult): ConnectionTest {
  const code: unknown = dto.errorCode;
  return {
    ok: dto.ok,
    status: required(oneOf(dto.status, STATUSES)),
    checkedAt: toDateOrNull(dto.checkedAt),
    errorCode: typeof code === 'string' && code !== '' ? code : null,
  };
}

/** Only the identifiers and the name of a tracker project: nothing about people. */
export function mapTrackerProject(dto: ConnectionProjectDto): TrackerProject {
  return {
    externalId: dto.externalId,
    key: dto.key,
    name: dto.name,
    alreadyLinked: dto.alreadyLinked === true,
  };
}
