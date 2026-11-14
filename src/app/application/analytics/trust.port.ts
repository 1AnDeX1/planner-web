import { TrustReport } from '../../domain/analytics/trust-report';

/** "Can it be trusted": any member of the project may read it. */
export abstract class TrustPort {
  /** `months` is the window in calendar months. Rejects with `AppError`. */
  abstract get(projectId: string, months: number): Promise<TrustReport>;
}
