import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProjectAdminPort } from '../../../application/admin/project-admin.port';
import { DeleteProjectRequest, ProjectsClient } from '../generated/api';

@Injectable()
export class ProjectAdminAdapter extends ProjectAdminPort {
  private readonly client = inject(ProjectsClient);

  /** The key goes in the body of the request, never in the address; it is not logged. */
  override async remove(projectId: string, confirmKey: string): Promise<void> {
    await firstValueFrom(
      this.client.deleteProject(projectId, DeleteProjectRequest.fromJS({ confirmKey })),
    );
  }
}
