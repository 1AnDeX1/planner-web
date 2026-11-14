import { EstimationGroupBy, EstimationReport } from '../../domain/analytics/estimation-report';

/** Team analytics of the estimates: only a team lead may read it (anyone else gets a 403). */
export abstract class EstimationAnalyticsPort {
  /** Rejects with `AppError`. */
  abstract get(projectId: string, groupBy: EstimationGroupBy): Promise<EstimationReport>;
}
