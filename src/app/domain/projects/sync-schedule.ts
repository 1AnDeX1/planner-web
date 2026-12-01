export type AutoSyncMode = 'off' | 'hourly' | 'every6h' | 'daily';

export const AUTO_SYNC_MODES: readonly AutoSyncMode[] = ['off', 'hourly', 'every6h', 'daily'];

export function isAutoSyncMode(value: unknown): value is AutoSyncMode {
  return AUTO_SYNC_MODES.some((mode) => mode === value);
}

export type SuspensionReason = 'credentialsRejected';

/** The scheduled imports of a project, as the API reports them (`SyncScheduleDto`). */
export interface SyncSchedule {
  readonly mode: AutoSyncMode;
  /** An estimate of the server; `null` when nothing is planned. */
  readonly nextRunAt: Date | null;
  /** When the latest successful import finished, whoever started it; `null` before the first. */
  readonly lastSuccessAt: Date | null;
  readonly consecutiveFailures: number;
  readonly suspension: SuspensionReason | null;
}

/** What to say instead of the time of the next run, or `null` when there is a time. */
export function noNextRun(schedule: SyncSchedule): 'notPlanned' | 'suspended' | null {
  if (schedule.nextRunAt !== null) {
    return null;
  }
  return schedule.mode === 'off' ? 'notPlanned' : 'suspended';
}
