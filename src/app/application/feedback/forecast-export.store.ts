import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { ExportedFile, ForecastExportQuery } from '../../domain/feedback/csv-export';
import { ForecastExportPort } from './forecast-export.port';

/**
 * One export at a time. The file is handed to the caller and not kept. Provided per page: after
 * leaving it, or after `reset`, an answer still on its way gives no file.
 */
@Injectable()
export class ForecastExportStore {
  private readonly port = inject(ForecastExportPort);
  private requestCounter = 0;

  private readonly preparingState = signal(false);
  private readonly errorState = signal<AppError | null>(null);

  readonly preparing = this.preparingState.asReadonly();
  readonly error = this.errorState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.requestCounter++;
    });
  }

  /** The file, or `null`: it failed (see `error`), is already being made, or is no longer wanted. */
  async export(projectId: string, query: ForecastExportQuery): Promise<ExportedFile | null> {
    if (this.preparingState()) {
      return null;
    }
    const requestId = ++this.requestCounter;
    this.preparingState.set(true);
    this.errorState.set(null);
    try {
      const file = await this.port.exportCsv(projectId, query);
      if (requestId !== this.requestCounter) {
        return null;
      }
      this.preparingState.set(false);
      return file;
    } catch (error) {
      if (requestId === this.requestCounter) {
        this.errorState.set(asAppError(error));
        this.preparingState.set(false);
      }
      return null;
    }
  }

  reset(): void {
    this.requestCounter++;
    this.preparingState.set(false);
    this.errorState.set(null);
  }
}
