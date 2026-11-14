import { Project } from '../../domain/projects/project';

/** Creating and reading a project. Rejects with `AppError`. */
export abstract class ProjectsPort {
  /** The project gets its name from the tracker; the author becomes its team lead. */
  abstract create(connectionId: string, externalProjectId: string): Promise<Project>;
  abstract get(projectId: string): Promise<Project>;
}
