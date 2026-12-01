import { ForecastsPort } from '../app/application/forecasts/forecasts.port';
import { AppError } from '../app/domain/common/app-error';
import { ForecastListPage } from '../app/domain/feedback/forecast-list-item';
import { applyRecalcState } from '../app/domain/forecasts/analog';
import { Forecast } from '../app/domain/forecasts/forecast';
import { ForecastRequest } from '../app/domain/forecasts/forecast-request';
import { RecalcState, fromForecast } from '../app/domain/forecasts/recalc-state';
import { forecastLink, okForecast } from './fixtures/forecast';

/**
 * Fake: a working in-memory forecast service. It stores forecasts, keeps the user's actions with
 * them like the real server, gives a new revision for each recalculation and pages the list.
 * It computes no forecast: the numbers are those of the stored fixture.
 *
 * It also records its calls, so a test can use it as a spy.
 */
export class FakeForecastsPort extends ForecastsPort {
  private readonly stored = new Map<string, Forecast>();
  private created = 0;

  readonly createCalls: ForecastRequest[] = [];
  readonly getCalls: string[] = [];
  readonly recalculateCalls: RecalcState[] = [];
  readonly listCalls: { projectId: string; page: number; pageSize: number }[] = [];
  /** The next call of any method fails with this error, once. */
  failNext: AppError | null = null;

  constructor(initial: readonly Forecast[] = []) {
    super();
    initial.forEach((forecast) => this.put(forecast));
  }

  put(forecast: Forecast): void {
    this.stored.set(forecast.id, forecast);
  }

  override async create(projectId: string, request: ForecastRequest): Promise<Forecast> {
    this.createCalls.push(request);
    this.fail();
    const forecast = okForecast({
      id: `created-${++this.created}`,
      projectId,
      confidentInTask: request.confidentInTask,
      input: {
        title: request.title,
        description: request.description,
        issueType: request.issueType,
        components: request.components,
        labels: request.labels,
        userEstimateMinutes: request.userEstimateMinutes,
      },
    });
    this.put(forecast);
    return forecast;
  }

  override async get(projectId: string, forecastId: string): Promise<Forecast> {
    this.getCalls.push(forecastId);
    this.fail();
    return this.find(projectId, forecastId);
  }

  override async recalculate(
    projectId: string,
    forecastId: string,
    state: RecalcState,
  ): Promise<Forecast> {
    this.recalculateCalls.push(state);
    this.fail();
    const before = this.find(projectId, forecastId);
    const next: Forecast = {
      ...before,
      revision: before.revision + 1,
      input: { ...before.input, userEstimateMinutes: state.userEstimateMinutes },
      userActions: { excluded: state.excluded, forced: state.forced },
      analogs: applyRecalcState(before.analogs, state),
      previous: {
        revision: before.revision,
        range: before.range,
        riskLevel: before.risk?.level ?? null,
        exceedProbability: before.risk?.exceedProbability ?? null,
      },
    };
    this.put(next);
    return next;
  }

  override async list(
    projectId: string,
    page: number,
    pageSize: number,
  ): Promise<ForecastListPage> {
    this.listCalls.push({ projectId, page, pageSize });
    this.fail();
    const own = [...this.stored.values()].filter((item) => item.projectId === projectId);
    return {
      page,
      pageSize,
      totalCount: own.length,
      items: own.slice((page - 1) * pageSize, page * pageSize).map((item) => ({
        id: item.id,
        title: item.input.title,
        createdAt: item.createdAt,
        status: item.status,
        range: item.range,
        userEstimateMinutes: item.input.userEstimateMinutes,
        link: item.link,
      })),
    };
  }

  override async link(projectId: string, forecastId: string, issueKey: string): Promise<Forecast> {
    this.fail();
    const forecast = this.find(projectId, forecastId);
    if (forecast.link?.state === 'completed') {
      throw new AppError({ status: 409, code: 'forecast.already_resolved' });
    }
    const linked: Forecast = {
      ...forecast,
      link: forecastLink({ issueKey }),
      actualStatus: 'pending',
    };
    this.put(linked);
    return linked;
  }

  override async unlink(projectId: string, forecastId: string): Promise<Forecast> {
    this.fail();
    const forecast = this.find(projectId, forecastId);
    if (forecast.link?.state === 'completed') {
      throw new AppError({ status: 409, code: 'forecast.already_resolved' });
    }
    const unlinked: Forecast = { ...forecast, link: null, actualStatus: 'notLinked' };
    this.put(unlinked);
    return unlinked;
  }

  /** What the server stores now. */
  current(forecastId: string): Forecast {
    const forecast = this.stored.get(forecastId);
    if (forecast === undefined) {
      throw new Error(`The fake has no forecast ${forecastId}.`);
    }
    return forecast;
  }

  /** The state the fake holds for a forecast. */
  stateOf(forecastId: string): RecalcState {
    return fromForecast(this.current(forecastId));
  }

  private find(projectId: string, forecastId: string): Forecast {
    const forecast = this.stored.get(forecastId);
    if (forecast === undefined || forecast.projectId !== projectId) {
      throw new AppError({ status: 404, code: 'forecast.not_found' });
    }
    return forecast;
  }

  private fail(): void {
    const error = this.failNext;
    if (error !== null) {
      this.failNext = null;
      throw error;
    }
  }
}
