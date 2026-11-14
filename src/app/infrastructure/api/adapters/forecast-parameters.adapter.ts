import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ForecastParametersPort } from '../../../application/admin/forecast-parameters.port';
import {
  ForecastParameterSettings,
  ParameterValues,
  toPatchBody,
} from '../../../domain/admin/forecast-parameters';
import { JsonObject, ProjectsClient } from '../generated/api';
import { mapParameterSettings, mapPatchedValues } from './admin.mapper';

@Injectable()
export class ForecastParametersAdapter extends ForecastParametersPort {
  private readonly client = inject(ProjectsClient);

  override async get(projectId: string): Promise<ForecastParameterSettings> {
    return mapParameterSettings(await firstValueFrom(this.client.getForecastParameters(projectId)));
  }

  override async patch(projectId: string, changes: ParameterValues): Promise<ParameterValues> {
    const body = JsonObject.fromJS(toPatchBody(changes));
    return mapPatchedValues(
      await firstValueFrom(this.client.updateForecastParameters(projectId, body)),
    );
  }
}
