import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProjectsPort } from '../../../application/projects/projects.port';
import { Project } from '../../../domain/projects/project';
import { CreateProjectRequest, ProjectsClient } from '../generated/api';
import { mapProject } from './projects.mapper';

@Injectable()
export class ProjectsAdapter extends ProjectsPort {
  private readonly client = inject(ProjectsClient);

  override async create(connectionId: string, externalProjectId: string): Promise<Project> {
    const body = CreateProjectRequest.fromJS({ connectionId, externalProjectId });
    return mapProject(await firstValueFrom(this.client.createProject(body)));
  }

  override async get(projectId: string): Promise<Project> {
    return mapProject(await firstValueFrom(this.client.getProject(projectId)));
  }
}
