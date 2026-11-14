import { DataQuality } from '../../domain/projects/data-quality';

/** The data-quality report of a project (team lead). Rejects with `AppError`. */
export abstract class DataQualityPort {
  abstract get(projectId: string): Promise<DataQuality>;
}
