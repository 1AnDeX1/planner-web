import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ForecastInputOptionsPort } from '../../../application/forecasts/forecast-input-options.port';
import { ForecastInputOptions } from '../../../domain/forecasts/forecast-input-options';
import { ForecastInputOptionsClient, ForecastInputValueDto } from '../generated/api';

function mapValues(values: readonly ForecastInputValueDto[]) {
  return values.map((item) => ({ name: item.name, count: item.count }));
}

@Injectable()
export class ForecastInputOptionsAdapter extends ForecastInputOptionsPort {
  private readonly client = inject(ForecastInputOptionsClient);

  override async get(projectId: string): Promise<ForecastInputOptions> {
    const dto = await firstValueFrom(this.client.getForecastInputOptions(projectId));
    return {
      types: dto.types.map((item) => ({
        name: item.name,
        eligibleCount: item.eligibleCount,
        forecastable: item.forecastable,
      })),
      components: mapValues(dto.components),
      labels: mapValues(dto.labels),
    };
  }
}
