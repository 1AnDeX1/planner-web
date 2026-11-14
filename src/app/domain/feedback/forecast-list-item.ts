import { ForecastRange, ForecastStatus } from '../forecasts/forecast';
import { ForecastLink, isFinal } from './forecast-link';

/** One row of "My forecasts", as the list endpoint gives it (it carries no task text beyond the title). */
export interface ForecastListItem {
  readonly id: string;
  readonly title: string;
  readonly createdAt: Date;
  readonly status: ForecastStatus;
  /** `null` for a refusal. */
  readonly range: ForecastRange | null;
  readonly userEstimateMinutes: number | null;
  readonly link: ForecastLink | null;
}

/** One page of the list. */
export interface ForecastListPage {
  readonly items: readonly ForecastListItem[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}

/** A view of the list; one at a time, so the choices cannot contradict each other. */
export type ListFilter = 'all' | 'withFact' | 'unlinked' | 'abstained';

export const LIST_FILTERS: readonly ListFilter[] = ['all', 'withFact', 'unlinked', 'abstained'];

/** Picks rows; nothing is computed. The order of the rows is the server's. */
export function applyListFilter(
  items: readonly ForecastListItem[],
  filter: ListFilter,
): readonly ForecastListItem[] {
  switch (filter) {
    case 'all':
      return items;
    case 'withFact':
      return items.filter((item) => isFinal(item.link));
    case 'unlinked':
      return items.filter((item) => item.link === null);
    case 'abstained':
      return items.filter((item) => item.status === 'abstained');
  }
}
