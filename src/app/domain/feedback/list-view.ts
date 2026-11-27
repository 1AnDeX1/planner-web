import { ForecastListItem, ListFilter, applyListFilter } from './forecast-list-item';
import { ResultKind, resultKindOf } from './outcome';

/**
 * Which rows of "My forecasts" are shown and in what order. The server has no search, filter or
 * order, so this picks and arranges rows it sent; no number is worked out from them.
 */
export interface ListQuery {
  readonly filter: ListFilter;
  /** Text looked for in the title and in the key of the linked issue. */
  readonly search: string;
  /** `yyyy-mm-dd` of the first and the last day of creation, both included; empty: open. */
  readonly fromDay: string;
  readonly toDay: string;
}

export const NO_LIST_QUERY: ListQuery = { filter: 'all', search: '', fromDay: '', toDay: '' };

export type SortColumn = 'date' | 'range' | 'result';

export interface ListSort {
  readonly column: SortColumn;
  readonly direction: 'asc' | 'desc';
}

/** Newest first, as the server sends them. */
export const DEFAULT_LIST_SORT: ListSort = { column: 'date', direction: 'desc' };

/** The day a moment falls on in the browser's time zone, as a date input writes it. */
export function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function selectRows(
  items: readonly ForecastListItem[],
  query: ListQuery,
): readonly ForecastListItem[] {
  const search = query.search.trim().toLocaleLowerCase('uk');
  return applyListFilter(items, query.filter).filter((item) => {
    const day = localDay(item.createdAt);
    return (
      (query.fromDay === '' || day >= query.fromDay) &&
      (query.toDay === '' || day <= query.toDay) &&
      (search === '' ||
        item.title.toLocaleLowerCase('uk').includes(search) ||
        (item.link?.issueKey.toLocaleLowerCase('uk').includes(search) ?? false))
    );
  });
}

/** The order of "result": what has a fact first, then what waits for one, then what never will. */
const RESULT_ORDER: readonly ResultKind[] = [
  'above',
  'within',
  'below',
  'pending',
  'noFact',
  'unlinked',
  'noForecast',
];

/**
 * A stable order. "Range" goes by P50 as the API gave it; rows without a range stay at the end in
 * both directions.
 */
export function sortRows(
  items: readonly ForecastListItem[],
  sort: ListSort,
): readonly ForecastListItem[] {
  const sign = sort.direction === 'asc' ? 1 : -1;
  const key = (item: ForecastListItem): number | null => {
    switch (sort.column) {
      case 'date':
        return item.createdAt.getTime();
      case 'range':
        return item.range?.p50Minutes ?? null;
      case 'result':
        return RESULT_ORDER.indexOf(resultKindOf(item.status, item.link, item.range));
    }
  };
  return [...items].sort((first, second) => {
    const a = key(first);
    const b = key(second);
    if (a === null || b === null) {
      return a === b ? 0 : a === null ? 1 : -1;
    }
    return (a - b) * sign;
  });
}
