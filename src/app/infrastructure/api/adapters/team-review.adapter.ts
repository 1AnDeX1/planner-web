import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TeamReviewPort } from '../../../application/analytics/team-review.port';
import { DataCoverageReport } from '../../../domain/analytics/data-coverage-report';
import { SystemVsHumanReport } from '../../../domain/analytics/system-vs-human-report';
import { ProjectAnalyticsClient } from '../generated/api';
import { mapDataCoverage, mapSystemVsHuman } from './analytics-pages.mapper';

/** Calls `GET /projects/{id}/analytics/data-coverage` and `.../system-vs-human`. */
@Injectable()
export class TeamReviewAdapter extends TeamReviewPort {
  private readonly client = inject(ProjectAnalyticsClient);

  override async getDataCoverage(projectId: string): Promise<DataCoverageReport> {
    return mapDataCoverage(await firstValueFrom(this.client.getDataCoverageAnalytics(projectId)));
  }

  override async getSystemVsHuman(projectId: string): Promise<SystemVsHumanReport> {
    return mapSystemVsHuman(await firstValueFrom(this.client.getSystemVsHumanAnalytics(projectId)));
  }
}
