import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TrackerLinksAdminPort } from '../../../application/admin/tracker-links-admin.port';
import { ProjectTrackerLinksClient } from '../generated/api';

/** Only the ids of the members are read: the answer has nothing else about the account. */
@Injectable()
export class TrackerLinksAdminAdapter extends TrackerLinksAdminPort {
  private readonly client = inject(ProjectTrackerLinksClient);

  override async list(projectId: string): Promise<readonly string[]> {
    return (await firstValueFrom(this.client.listProjectTrackerLinks(projectId))).map(
      (item) => item.userId,
    );
  }

  override async revoke(projectId: string, userId: string): Promise<void> {
    await firstValueFrom(this.client.revokeTrackerLink(projectId, userId));
  }
}
