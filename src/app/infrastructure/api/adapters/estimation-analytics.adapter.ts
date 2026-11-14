import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { EstimationAnalyticsPort } from '../../../application/analytics/estimation-analytics.port';
import { EstimationGroupBy, EstimationReport } from '../../../domain/analytics/estimation-report';
import { ProjectAnalyticsClient } from '../generated/api';
import { mapEstimation } from './analytics.mapper';

/** Calls `GET /projects/{id}/analytics/estimation?groupBy=`. */
@Injectable()
export class EstimationAnalyticsAdapter extends EstimationAnalyticsPort {
  private readonly client = inject(ProjectAnalyticsClient);

  override async get(projectId: string, groupBy: EstimationGroupBy): Promise<EstimationReport> {
    return mapEstimation(
      await firstValueFrom(this.client.getEstimationAnalytics(projectId, groupBy)),
    );
  }
}
