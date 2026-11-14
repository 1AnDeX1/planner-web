import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ForecastsPort } from '../../../application/forecasts/forecasts.port';
import { ForecastListPage } from '../../../domain/feedback/forecast-list-item';
import { Forecast } from '../../../domain/forecasts/forecast';
import { ForecastRequest } from '../../../domain/forecasts/forecast-request';
import { RecalcState } from '../../../domain/forecasts/recalc-state';
import { CreateForecastRequest, ForecastsClient, LinkForecastRequest } from '../generated/api';
import { mapForecastListPage } from './feedback.mapper';
import { mapForecast } from './forecast.mapper';
import { toRecalculateRequest } from './recalculate-request.mapper';

@Injectable()
export class ForecastsAdapter extends ForecastsPort {
  private readonly client = inject(ForecastsClient);

  override async create(projectId: string, request: ForecastRequest): Promise<Forecast> {
    // The generated request class has no data constructor, hence `fromJS`. Absent values are
    // left out of the body.
    const body = CreateForecastRequest.fromJS({
      title: request.title,
      description: request.description ?? undefined,
      issueType: request.issueType ?? undefined,
      components: [...request.components],
      labels: [...request.labels],
      complexity: request.complexity ?? undefined,
      userEstimateMinutes: request.userEstimateMinutes ?? undefined,
    });
    return mapForecast(await firstValueFrom(this.client.createForecast(projectId, body)));
  }

  override async get(projectId: string, forecastId: string): Promise<Forecast> {
    return mapForecast(await firstValueFrom(this.client.getForecast(projectId, forecastId)));
  }

  override async recalculate(
    projectId: string,
    forecastId: string,
    state: RecalcState,
  ): Promise<Forecast> {
    const body = toRecalculateRequest(state);
    return mapForecast(
      await firstValueFrom(this.client.recalculateForecast(projectId, forecastId, body)),
    );
  }

  override async list(
    projectId: string,
    page: number,
    pageSize: number,
  ): Promise<ForecastListPage> {
    return mapForecastListPage(
      await firstValueFrom(this.client.listForecasts(projectId, page, pageSize)),
    );
  }

  override async link(projectId: string, forecastId: string, issueKey: string): Promise<Forecast> {
    const body = LinkForecastRequest.fromJS({ issueKey });
    return mapForecast(await firstValueFrom(this.client.linkForecast(projectId, forecastId, body)));
  }

  override async unlink(projectId: string, forecastId: string): Promise<Forecast> {
    return mapForecast(await firstValueFrom(this.client.unlinkForecast(projectId, forecastId)));
  }
}
