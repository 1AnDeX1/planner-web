import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CalibrationPort } from '../../../application/analytics/calibration.port';
import {
  CalibrationReport,
  TypeAccuracyReport,
} from '../../../domain/analytics/calibration-report';
import { ProjectAnalyticsClient } from '../generated/api';
import { mapCalibration, mapTypeAccuracy } from './analytics-pages.mapper';

/** Calls `GET /projects/{id}/analytics/calibration` and `.../by-type`. */
@Injectable()
export class CalibrationAdapter extends CalibrationPort {
  private readonly client = inject(ProjectAnalyticsClient);

  override async getCalibration(projectId: string): Promise<CalibrationReport> {
    return mapCalibration(await firstValueFrom(this.client.getCalibrationAnalytics(projectId)));
  }

  override async getByType(projectId: string): Promise<TypeAccuracyReport> {
    return mapTypeAccuracy(await firstValueFrom(this.client.getTypeAnalytics(projectId)));
  }
}
