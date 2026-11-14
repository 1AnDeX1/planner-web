import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AccuracyPort } from '../../../application/feedback/accuracy.port';
import { AccuracyProfile } from '../../../domain/feedback/accuracy';
import { MeAccuracyClient } from '../generated/api';
import { mapAccuracy } from './feedback.mapper';

/**
 * Calls `GET /me/accuracy?projectId=`. The only argument is the project: the API takes the user
 * from the access token, so there is no way to ask for another person's profile.
 */
@Injectable()
export class AccuracyAdapter extends AccuracyPort {
  private readonly client = inject(MeAccuracyClient);

  override async getMine(projectId: string): Promise<AccuracyProfile> {
    return mapAccuracy(await firstValueFrom(this.client.getMyAccuracy(projectId)));
  }
}
