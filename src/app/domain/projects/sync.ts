export type SyncKind = 'full' | 'incremental' | 'recompute';
export type SyncStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export type SyncRequester = 'user' | 'schedule';

export const SYNC_KINDS: readonly SyncKind[] = ['full', 'incremental', 'recompute'];

export function isSyncKind(value: unknown): value is SyncKind {
  return SYNC_KINDS.some((kind) => kind === value);
}

/** One import or recomputation run (contract: `SyncRunDto`). */
export interface SyncRun {
  readonly id: string;
  readonly kind: SyncKind;
  readonly status: SyncStatus;
  readonly startedAt: Date | null;
  readonly finishedAt: Date | null;
  readonly fetchedCount: number;
  readonly upsertedCount: number;
  readonly eligibleCount: number;
  readonly ineligibleCount: number;
  /** Why the run failed (`tracker.*`, `sync.unexpected`, `stale`), or `null`. */
  readonly errorCode: string | null;
  readonly requestedBy: SyncRequester;
}

/**
 * The import "synchronise now" asks for: only the changes once an import has succeeded, the full
 * one before that (the server refuses an incremental import without a full one).
 */
export function kindForSyncNow(lastSuccessAt: Date | null): SyncKind {
  return lastSuccessAt === null ? 'full' : 'incremental';
}

/** Queued or running: a project has at most one such run. */
export function isActive(run: SyncRun): boolean {
  return run.status === 'queued' || run.status === 'running';
}
