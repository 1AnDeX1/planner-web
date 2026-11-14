import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SyncPort } from '../../../application/projects/sync.port';
import { SyncKind, SyncRun } from '../../../domain/projects/sync';
import { ProjectDataClient, StartSyncRequest } from '../generated/api';
import { mapSyncRun } from './sync.mapper';

const RUNS_PAGE_SIZE = 20;

@Injectable()
export class SyncAdapter extends SyncPort {
  private readonly client = inject(ProjectDataClient);

  override async start(projectId: string, kind: SyncKind): Promise<string> {
    const result = await firstValueFrom(
      this.client.startSync(projectId, StartSyncRequest.fromJS({ kind })),
    );
    return result.syncRunId;
  }

  override async listRuns(projectId: string): Promise<readonly SyncRun[]> {
    const page = await firstValueFrom(this.client.listSyncRuns(projectId, 1, RUNS_PAGE_SIZE));
    return page.items.map(mapSyncRun);
  }
}
