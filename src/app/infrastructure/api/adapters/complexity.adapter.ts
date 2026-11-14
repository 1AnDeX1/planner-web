import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ComplexityPort } from '../../../application/admin/complexity.port';
import { ComplexityMapping, ComplexityRule } from '../../../domain/admin/complexity-mapping';
import { ProjectsClient, UpdateComplexityMappingRequest } from '../generated/api';
import { mapComplexity } from './admin.mapper';

/** The mapping is part of the project (there is no read of its own); saving answers with the mapping. */
@Injectable()
export class ComplexityAdapter extends ComplexityPort {
  private readonly client = inject(ProjectsClient);

  override async get(projectId: string): Promise<ComplexityMapping> {
    return mapComplexity(
      (await firstValueFrom(this.client.getProject(projectId))).complexityMapping,
    );
  }

  override async save(
    projectId: string,
    rules: readonly ComplexityRule[],
  ): Promise<ComplexityMapping> {
    const body = UpdateComplexityMappingRequest.fromJS({
      rules: rules.map((rule) => ({ from: rule.from, to: rule.to, level: rule.level })),
    });
    return mapComplexity(
      await firstValueFrom(this.client.updateComplexityMapping(projectId, body)),
    );
  }
}
