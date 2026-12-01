import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SyncSchedulePort } from '../../../application/projects/sync-schedule.port';
import { AutoSyncMode, SyncSchedule } from '../../../domain/projects/sync-schedule';
import { ProjectDataClient, UpdateSyncScheduleRequest } from '../generated/api';
import { mapSyncSchedule } from './sync-schedule.mapper';

@Injectable()
export class SyncScheduleAdapter extends SyncSchedulePort {
  private readonly client = inject(ProjectDataClient);

  override async get(projectId: string): Promise<SyncSchedule> {
    return mapSyncSchedule(await firstValueFrom(this.client.getSyncSchedule(projectId)));
  }

  override async update(projectId: string, mode: AutoSyncMode): Promise<SyncSchedule> {
    const body = UpdateSyncScheduleRequest.fromJS({ autoSyncMode: mode });
    return mapSyncSchedule(await firstValueFrom(this.client.updateSyncSchedule(projectId, body)));
  }
}
