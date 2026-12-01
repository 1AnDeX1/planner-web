import { DataCoverageReport } from '../../domain/analytics/data-coverage-report';
import { SystemVsHumanReport } from '../../domain/analytics/system-vs-human-report';

/** Two pages only a team lead of the project may read (anyone else gets a 403). */
export abstract class TeamReviewPort {
  /** Rejects with `AppError`. */
  abstract getDataCoverage(projectId: string): Promise<DataCoverageReport>;

  /** Rejects with `AppError`. */
  abstract getSystemVsHuman(projectId: string): Promise<SystemVsHumanReport>;
}
