import { ForecastParameterSettings, ParameterValues } from '../../domain/admin/forecast-parameters';

/** The forecast parameters of one project. Rejects with `AppError`. */
export abstract class ForecastParametersPort {
  /** Values, defaults, which keys the current engine reads and the bounds `PATCH` enforces. Read-only. */
  abstract get(projectId: string): Promise<ForecastParameterSettings>;
  /** Partial update: only the changed keys. Returns the saved values. Field errors are keyed by the parameter. */
  abstract patch(projectId: string, changes: ParameterValues): Promise<ParameterValues>;
}
