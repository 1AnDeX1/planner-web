import { ProjectOverview } from '../../domain/overview/overview';

/** The first page of a project, for any member. Rejects with `AppError`. */
export abstract class OverviewPort {
  abstract get(projectId: string): Promise<ProjectOverview>;
}
