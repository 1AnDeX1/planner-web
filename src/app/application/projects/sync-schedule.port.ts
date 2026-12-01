import { AutoSyncMode, SyncSchedule } from '../../domain/projects/sync-schedule';

/** The scheduled imports of a project (team lead). Rejects with `AppError`. */
export abstract class SyncSchedulePort {
  abstract get(projectId: string): Promise<SyncSchedule>;
  /** Answers with the schedule as it is after the change. */
  abstract update(projectId: string, mode: AutoSyncMode): Promise<SyncSchedule>;
}
