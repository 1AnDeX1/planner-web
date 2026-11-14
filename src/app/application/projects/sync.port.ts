import { SyncKind, SyncRun } from '../../domain/projects/sync';

/** Imports of a project (team lead). Rejects with `AppError`. */
export abstract class SyncPort {
  /** Queues a run; `409 sync.already_running` rejects when one is queued or running. */
  abstract start(projectId: string, kind: SyncKind): Promise<string>;
  /** The latest runs, newest first. */
  abstract listRuns(projectId: string): Promise<readonly SyncRun[]>;
}
