import { Forecast } from '../../domain/forecasts/forecast';
import { ForecastRequest } from '../../domain/forecasts/forecast-request';
import { ForecastListPage } from '../../domain/feedback/forecast-list-item';
import { RecalcState } from '../../domain/forecasts/recalc-state';

/** Forecasts of the signed-in user. Every method rejects with `AppError`. */
export abstract class ForecastsPort {
  /** A refusal to forecast is a normal answer (`status: 'abstained'`), not an error. */
  abstract create(projectId: string, request: ForecastRequest): Promise<Forecast>;
  /** Rejects with `forecast.not_found` (404) for a missing forecast or someone else's. */
  abstract get(projectId: string, forecastId: string): Promise<Forecast>;
  /**
   * Calculates the forecast again from the complete state of the user's actions. Rejects with
   * `forecast.concurrent_update` (409) when another request recalculated it in the meantime, and
   * with `validation.failed` (`forced`: `not_found`, `completed_after_as_of`, ...) for a bad state.
   * A refusal is a normal answer.
   */
  abstract recalculate(
    projectId: string,
    forecastId: string,
    state: RecalcState,
  ): Promise<Forecast>;
  /**
   * One page of the user's own forecasts of the project (newest first, as the server orders them).
   * The server has no filters.
   */
  abstract list(projectId: string, page: number, pageSize: number): Promise<ForecastListPage>;
  /**
   * Links the forecast to an issue by its key (the issue may be completed, which gives the actual
   * time at once, or still open). Answers with the forecast as it now is. Rejects with
   * `validation.failed` (`issueKey`: `invalid_format`, `wrong_project`, `not_found`),
   * `forecast.already_resolved` (409: the actual time is known, the link is final) or `tracker.*`.
   */
  abstract link(projectId: string, forecastId: string, issueKey: string): Promise<Forecast>;
  /** Takes the link away; rejects with `forecast.already_resolved` once the actual time is known. */
  abstract unlink(projectId: string, forecastId: string): Promise<Forecast>;
}
