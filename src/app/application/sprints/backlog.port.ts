import {
  BacklogAccess,
  BacklogBatchItem,
  BacklogPage,
  BacklogQuery,
} from '../../domain/sprints/backlog';

/** The open issues of the tracker, read on demand. Every method rejects with `AppError`. */
export abstract class BacklogPort {
  /** What the tracker of the project can do (any member may ask). */
  abstract getAccess(projectId: string): Promise<BacklogAccess>;
  /**
   * Open issues in the order of the backlog. Rejects with `backlog.sprint_scope_unsupported` when
   * the project has no sprints, or with `tracker.*`.
   */
  abstract list(projectId: string, query: BacklogQuery): Promise<BacklogPage>;
  /**
   * A forecast for each key (1 to 30). The answer has one entry per key in the order sent; a key
   * that failed carries its error and does not undo the others.
   */
  abstract createForecasts(
    projectId: string,
    keys: readonly string[],
    confidentInTask: boolean,
  ): Promise<readonly BacklogBatchItem[]>;
}
