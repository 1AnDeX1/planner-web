import { startOfLocalDay } from '../common/local-day';
import { ListFilter } from './forecast-list-item';
import { ListQuery } from './list-view';

/** What the export of "My forecasts" asks the server for: the view, search and period of the page. */
export interface ForecastExportQuery {
  readonly filter: ListFilter;
  /** `null`: nothing is searched for. */
  readonly search: string | null;
  /** Moment of creation, included. */
  readonly from: Date | null;
  /** Moment of creation, excluded. */
  readonly to: Date | null;
}

/** A file the server made. */
export interface ExportedFile {
  readonly name: string;
  readonly content: Blob;
}

export const EXPORT_FALLBACK_NAME = 'forecasts.csv';

/**
 * The days of the page are whole local days, both included; the server takes moments, so the period
 * runs from the start of the first day to the start of the day after the last one.
 */
export function exportQuery(query: ListQuery): ForecastExportQuery {
  const search = query.search.trim();
  return {
    filter: query.filter,
    search: search === '' ? null : search,
    from: startOfLocalDay(query.fromDay),
    to: startOfLocalDay(query.toDay, 1),
  };
}

function decoded(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/**
 * The name of `Content-Disposition` (the encoded form wins over the plain one), without anything a
 * file name may not carry; the fallback when there is none.
 */
export function exportFileName(contentDisposition: string | null): string {
  const header = contentDisposition ?? '';
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
  const raw =
    (encoded === undefined ? null : decoded(encoded.trim())) ?? plain?.[1] ?? plain?.[2] ?? '';
  const name = raw.replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim();
  return name === '' || name.startsWith('.') ? EXPORT_FALLBACK_NAME : name;
}
