import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ForecastExportPort } from '../../../application/feedback/forecast-export.port';
import {
  ExportedFile,
  ForecastExportQuery,
  exportFileName,
} from '../../../domain/feedback/csv-export';
import { API_BASE_URL } from '../generated/api';
import { required } from './mapper-utils';

/**
 * `exportForecasts` is asked for without the generated client: the client reads every successful
 * answer as JSON, so it cannot take a CSV file, and it drops `Content-Disposition`. The token and
 * the errors are handled by the interceptors, as for any request.
 */
@Injectable()
export class ForecastExportAdapter extends ForecastExportPort {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL, { optional: true }) ?? '';

  override async exportCsv(projectId: string, query: ForecastExportQuery): Promise<ExportedFile> {
    // `URLSearchParams` encodes "+", which Angular's own parameters would leave to mean a space.
    const params = new URLSearchParams({ format: 'csv', filter: query.filter });
    if (query.search !== null) {
      params.set('search', query.search);
    }
    if (query.from !== null) {
      params.set('from', query.from.toISOString());
    }
    if (query.to !== null) {
      params.set('to', query.to.toISOString());
    }
    const path = `/api/v1/projects/${encodeURIComponent(projectId)}/forecasts/export`;
    const response = await firstValueFrom(
      this.http.get(`${this.baseUrl}${path}?${params.toString()}`, {
        observe: 'response',
        responseType: 'blob',
        headers: { Accept: 'text/csv' },
      }),
    );
    return {
      name: exportFileName(response.headers.get('Content-Disposition')),
      content: required(response.body),
    };
  }
}
