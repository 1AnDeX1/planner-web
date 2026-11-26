import { ForecastInputOptions } from '../../domain/forecasts/forecast-input-options';

/** The types, components and labels the forecast form offers. Rejects with `AppError`. */
export abstract class ForecastInputOptionsPort {
  abstract get(projectId: string): Promise<ForecastInputOptions>;
}
