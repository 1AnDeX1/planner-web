import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FacetsPort } from '../../../application/forecasts/facets.port';
import { Facets, FacetValue } from '../../../domain/forecasts/facets';
import { FacetValueDto, ProjectDataClient } from '../generated/api';

function mapValues(values: readonly FacetValueDto[]): FacetValue[] {
  return values.map((item) => ({ value: item.value, count: item.count }));
}

@Injectable()
export class FacetsAdapter extends FacetsPort {
  private readonly client = inject(ProjectDataClient);

  override async get(projectId: string): Promise<Facets> {
    const dto = await firstValueFrom(this.client.getFacets(projectId));
    return {
      issueTypes: mapValues(dto.issueTypes),
      components: mapValues(dto.components),
      labels: mapValues(dto.labels),
    };
  }
}
