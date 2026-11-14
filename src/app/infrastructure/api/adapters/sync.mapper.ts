import { SyncKind, SyncRequester, SyncRun, SyncStatus } from '../../../domain/projects/sync';
import { SyncRunDto } from '../generated/api';
import { oneOf, required, toDateOrNull } from './mapper-utils';

const KINDS: readonly SyncKind[] = ['full', 'incremental', 'recompute'];
const STATUSES: readonly SyncStatus[] = ['queued', 'running', 'succeeded', 'failed', 'cancelled'];
const REQUESTERS: readonly SyncRequester[] = ['user', 'schedule'];

export function mapSyncRun(dto: SyncRunDto): SyncRun {
  const code: unknown = dto.errorCode;
  return {
    id: dto.id,
    kind: required(oneOf(dto.kind, KINDS)),
    status: required(oneOf(dto.status, STATUSES)),
    startedAt: toDateOrNull(dto.startedAt),
    finishedAt: toDateOrNull(dto.finishedAt),
    fetchedCount: dto.fetchedCount,
    upsertedCount: dto.upsertedCount,
    eligibleCount: dto.eligibleCount,
    ineligibleCount: dto.ineligibleCount,
    errorCode: typeof code === 'string' && code !== '' ? code : null,
    requestedBy: oneOf(dto.requestedBy, REQUESTERS) ?? 'user',
  };
}
