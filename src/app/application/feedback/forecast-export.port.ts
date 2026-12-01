import { ExportedFile, ForecastExportQuery } from '../../domain/feedback/csv-export';

/** The user's own forecasts of a project as a file. Rejects with `AppError`. */
export abstract class ForecastExportPort {
  abstract exportCsv(projectId: string, query: ForecastExportQuery): Promise<ExportedFile>;
}
