import { CalibrationReport, TypeAccuracyReport } from '../../domain/analytics/calibration-report';

/** How the facts compare with the forecasts: any member of the project may read both. */
export abstract class CalibrationPort {
  /** Rejects with `AppError`. */
  abstract getCalibration(projectId: string): Promise<CalibrationReport>;

  /** Rejects with `AppError`. */
  abstract getByType(projectId: string): Promise<TypeAccuracyReport>;
}
