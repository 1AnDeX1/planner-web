import { ProjectStatus, StatusRoleChange } from '../../domain/projects/status-mapping';

export interface StatusMappingResult {
  readonly mappingVersion: number;
  /** Whether the roles really changed (then the server recomputes the history by itself). */
  readonly changed: boolean;
  readonly statuses: readonly ProjectStatus[];
}

/** Statuses of a project and their roles (team lead). Rejects with `AppError`. */
export abstract class StatusesPort {
  abstract list(projectId: string): Promise<readonly ProjectStatus[]>;
  abstract saveMapping(
    projectId: string,
    changes: readonly StatusRoleChange[],
  ): Promise<StatusMappingResult>;
}
