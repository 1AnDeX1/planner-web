import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ForecastParametersPort } from '../../../application/admin/forecast-parameters.port';
import {
  ForecastParameterSettings,
  ParameterChanges,
  SavedParameters,
} from '../../../domain/admin/forecast-parameters';
import { JsonObject, ProjectsClient } from '../generated/api';
import { mapParameterSettings, mapSavedParameters } from './admin.mapper';

@Injectable()
export class ForecastParametersAdapter extends ForecastParametersPort {
  private readonly client = inject(ProjectsClient);

  override async get(projectId: string): Promise<ForecastParameterSettings> {
    return mapParameterSettings(await firstValueFrom(this.client.getForecastParameters(projectId)));
  }

  override async patch(projectId: string, changes: ParameterChanges): Promise<SavedParameters> {
    const body = JsonObject.fromJS(
      changes.textMode === null
        ? changes.values
        : { ...changes.values, textMode: changes.textMode },
    );
    return mapSavedParameters(
      await firstValueFrom(this.client.updateForecastParameters(projectId, body)),
    );
  }
}
