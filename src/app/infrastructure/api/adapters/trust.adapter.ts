import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TrustPort } from '../../../application/analytics/trust.port';
import { TrustReport } from '../../../domain/analytics/trust-report';
import { ProjectAnalyticsClient } from '../generated/api';
import { mapTrust } from './analytics.mapper';

/** Calls `GET /projects/{id}/trust?months=`. */
@Injectable()
export class TrustAdapter extends TrustPort {
  private readonly client = inject(ProjectAnalyticsClient);

  override async get(projectId: string, months: number): Promise<TrustReport> {
    return mapTrust(await firstValueFrom(this.client.getTrust(projectId, months)));
  }
}
