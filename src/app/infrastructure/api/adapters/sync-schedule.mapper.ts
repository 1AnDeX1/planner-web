import {
  AUTO_SYNC_MODES,
  SuspensionReason,
  SyncSchedule,
} from '../../../domain/projects/sync-schedule';
import { SyncScheduleDto } from '../generated/api';
import { oneOf, required, toDateOrNull } from './mapper-utils';

const SUSPENSIONS: readonly SuspensionReason[] = ['credentialsRejected'];

export function mapSyncSchedule(dto: SyncScheduleDto): SyncSchedule {
  return {
    mode: required(oneOf(dto.autoSyncMode, AUTO_SYNC_MODES)),
    nextRunAt: toDateOrNull(dto.nextRunAt),
    lastSuccessAt: toDateOrNull(dto.lastSuccessAt),
    consecutiveFailures: dto.consecutiveFailures,
    suspension: oneOf(dto.suspensionReason, SUSPENSIONS),
  };
}
