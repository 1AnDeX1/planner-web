import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { StatusMappingResult, StatusesPort } from '../../../application/projects/statuses.port';
import { ProjectStatus, StatusRoleChange } from '../../../domain/projects/status-mapping';
import { ProjectsClient, UpdateStatusMappingRequest } from '../generated/api';
import { mapStatus } from './projects.mapper';

@Injectable()
export class StatusesAdapter extends StatusesPort {
  private readonly client = inject(ProjectsClient);

  override async list(projectId: string): Promise<readonly ProjectStatus[]> {
    return (await firstValueFrom(this.client.listProjectStatuses(projectId))).map(mapStatus);
  }

  override async saveMapping(
    projectId: string,
    changes: readonly StatusRoleChange[],
  ): Promise<StatusMappingResult> {
    const body = UpdateStatusMappingRequest.fromJS({
      statuses: changes.map((item) => ({ statusId: item.statusId, role: item.role })),
    });
    const result = await firstValueFrom(this.client.updateStatusMapping(projectId, body));
    return {
      mappingVersion: result.mappingVersion,
      changed: result.changed,
      statuses: result.statuses.map(mapStatus),
    };
  }
}
