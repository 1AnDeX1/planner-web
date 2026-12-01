import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OverviewPort } from '../../../application/overview/overview.port';
import { ProjectOverview } from '../../../domain/overview/overview';
import { ProjectOverviewClient } from '../generated/api';
import { mapProjectOverview } from './overview.mapper';

@Injectable()
export class OverviewAdapter extends OverviewPort {
  private readonly client = inject(ProjectOverviewClient);

  override async get(projectId: string): Promise<ProjectOverview> {
    return mapProjectOverview(await firstValueFrom(this.client.getProjectOverview(projectId)));
  }
}
