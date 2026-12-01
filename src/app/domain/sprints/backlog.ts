import { FieldErrors } from '../common/app-error';
import { ForecastStatus } from '../forecasts/forecast';

/** The open issues of the tracker and the forecasts made from them. */

export type BacklogScope = 'backlog' | 'activeSprint';

/** The most keys one batch takes (the contract). */
export const BACKLOG_BATCH_MAX = 30;
/** The longest text the search takes (the contract). */
export const BACKLOG_TEXT_MAX = 200;
/** Issues asked for at a time. */
export const BACKLOG_PAGE_SIZE = 50;
/** The largest offset the contract takes. */
export const BACKLOG_MAX_OFFSET = 1000;

/** What the tracker of the project can do. */
export interface BacklogAccess {
  readonly supportsBacklog: boolean;
  readonly supportsSprints: boolean;
}

/** An open issue as the tracker describes it now; nothing about people. */
export interface BacklogIssue {
  readonly key: string;
  readonly title: string;
  readonly issueType: string;
  readonly originalEstimateMinutes: number | null;
}

export interface BacklogPage {
  readonly items: readonly BacklogIssue[];
  readonly offset: number;
  readonly limit: number;
  readonly hasMore: boolean;
}

export interface BacklogQuery {
  readonly scope: BacklogScope;
  readonly text: string;
  readonly offset: number;
}

/** What happened to one key of a batch: a forecast, or an error. */
export interface BacklogBatchItem {
  readonly key: string;
  readonly forecastId: string | null;
  readonly forecastStatus: ForecastStatus | null;
  /** The user already had a forecast of this issue; it was not made again. */
  readonly reused: boolean;
  readonly error: { readonly code: string; readonly fieldErrors: FieldErrors } | null;
}

export type BatchOutcome = 'success' | 'refused' | 'failed';

export function batchOutcome(item: BacklogBatchItem): BatchOutcome {
  if (item.forecastId === null) {
    return 'failed';
  }
  return item.forecastStatus === 'abstained' ? 'refused' : 'success';
}
