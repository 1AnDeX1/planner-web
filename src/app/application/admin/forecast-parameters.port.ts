import {
  ForecastParameterSettings,
  ParameterChanges,
  SavedParameters,
} from '../../domain/admin/forecast-parameters';

/** The forecast parameters of one project. Rejects with `AppError`. */
export abstract class ForecastParametersPort {
  /** Values, defaults, bounds, the text mode and the state of the concept index. Read-only. */
  abstract get(projectId: string): Promise<ForecastParameterSettings>;
  /** Partial update: only the changed keys. Returns the saved values. Field errors are keyed by the parameter. */
  abstract patch(projectId: string, changes: ParameterChanges): Promise<SavedParameters>;
}
