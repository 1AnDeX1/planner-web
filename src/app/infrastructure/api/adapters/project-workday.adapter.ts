import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProjectWorkdayPort } from '../../../application/projects/project-workday.port';
import { ProjectsClient } from '../generated/api';

/** The working-day length is part of the project, which every member may read. */
@Injectable()
export class ProjectWorkdayAdapter extends ProjectWorkdayPort {
  private readonly client = inject(ProjectsClient);

  override async getWorkdayMinutes(projectId: string): Promise<number> {
    const project = await firstValueFrom(this.client.getProject(projectId));
    return project.workDayMinutes;
  }
}
