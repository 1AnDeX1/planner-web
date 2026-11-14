import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DataQualityPort } from '../../../application/projects/data-quality.port';
import { DataQuality } from '../../../domain/projects/data-quality';
import { ProjectDataClient } from '../generated/api';
import { mapDataQuality } from './data-quality.mapper';

@Injectable()
export class DataQualityAdapter extends DataQualityPort {
  private readonly client = inject(ProjectDataClient);

  override async get(projectId: string): Promise<DataQuality> {
    return mapDataQuality(await firstValueFrom(this.client.getDataQuality(projectId)));
  }
}
