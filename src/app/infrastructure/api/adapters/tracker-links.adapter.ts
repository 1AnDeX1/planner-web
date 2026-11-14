import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TrackerLinksPort } from '../../../application/feedback/tracker-links.port';
import { TrackerAccountCandidate, TrackerLinkStatus } from '../../../domain/feedback/tracker-link';
import { MeTrackerLinksClient, PutTrackerLinkRequest } from '../generated/api';
import { mapCandidate, mapTrackerLinkStatus } from './feedback.mapper';

/**
 * The user's own link to a tracker account, per project (`/me/tracker-links/{projectId}`). The
 * names the search returns go straight to the caller; nothing is logged or kept here.
 */
@Injectable()
export class TrackerLinksAdapter extends TrackerLinksPort {
  private readonly client = inject(MeTrackerLinksClient);

  override async getStatus(projectId: string): Promise<TrackerLinkStatus> {
    return mapTrackerLinkStatus(await firstValueFrom(this.client.getTrackerLink(projectId)));
  }

  override async searchCandidates(
    projectId: string,
    query: string,
  ): Promise<readonly TrackerAccountCandidate[]> {
    const found = await firstValueFrom(this.client.searchTrackerPersons(projectId, query));
    return found.map(mapCandidate);
  }

  override async claim(projectId: string, accountId: string): Promise<TrackerLinkStatus> {
    const body = PutTrackerLinkRequest.fromJS({ externalAccountId: accountId });
    return mapTrackerLinkStatus(await firstValueFrom(this.client.putTrackerLink(projectId, body)));
  }

  override async revoke(projectId: string): Promise<void> {
    await firstValueFrom(this.client.deleteTrackerLink(projectId));
  }
}
