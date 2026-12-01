import { Injectable, inject } from '@angular/core';
import {
  CalibrationReport,
  isTypeAccuracyEmpty,
  TypeAccuracyReport,
} from '../../domain/analytics/calibration-report';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { CalibrationPort } from './calibration.port';
import { ReportLoader } from './report-loader';

/**
 * The calibration of the project and its hits by type. The two load on their own, so a failure of
 * one does not hide the other.
 */
@Injectable()
export class CalibrationStore {
  private readonly port = inject(CalibrationPort);

  readonly calibration = new ReportLoader<CalibrationReport>((report) => {
    switch (report.status) {
      case 'ok':
        return 'ready';
      case 'noData':
        return 'empty';
      case 'hidden':
        return 'hidden';
      case 'insufficientData':
        return 'insufficient';
    }
  });

  /** A page whose types are all hidden still lists their names, so it is `ready` then. */
  readonly byType = new ReportLoader<TypeAccuracyReport>((report) => {
    if (isTypeAccuracyEmpty(report)) {
      return 'empty';
    }
    return report.types.length === 0 ? 'hidden' : 'ready';
  });

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  loadCalibration(projectId: string): Promise<void> {
    return this.calibration.load(() => this.port.getCalibration(projectId));
  }

  loadByType(projectId: string): Promise<void> {
    return this.byType.load(() => this.port.getByType(projectId));
  }

  reset(): void {
    this.calibration.reset();
    this.byType.reset();
  }
}
