export type StatusRole = 'inWork' | 'waiting' | 'notCounted';

/**
 * A stretch of time an issue spent in one status. `calendarMinutes` is the plain difference between
 * the two moments (weekends and nights included): it is NOT the active time, which only the API
 * reports (`activeMinutes`). It is `null` for an interval that is still open.
 */
export interface StatusInterval {
  readonly statusName: string;
  readonly role: StatusRole;
  readonly startedAt: Date;
  readonly endedAt: Date | null;
  readonly calendarMinutes: number | null;
}

/** A hit of the search for an issue to add as an analog. */
export interface IssueSearchItem {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly issueType: string;
  readonly completedAt: Date;
  readonly activeMinutes: number;
  readonly url: string;
}

/** One completed issue, as the side panel of an analog shows it. */
export interface IssueDetails {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly descriptionTruncated: boolean;
  readonly originalEstimateMinutes: number | null;
  readonly activeMinutes: number;
  readonly createdAt: Date;
  readonly completedAt: Date;
  readonly url: string;
  readonly timeline: readonly StatusInterval[];
}

/** Whole minutes between two moments; `null` while the end is still open. Never negative. */
export function calendarMinutesBetween(start: Date, end: Date | null): number | null {
  if (end === null) {
    return null;
  }
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
}

/** One segment of the timeline bar: position and width in percent of the bar. */
export interface TimelineSegment {
  readonly interval: StatusInterval;
  readonly offsetPercent: number;
  readonly widthPercent: number;
}

/** Share of the bar given to an interval that is still open (it has no length to scale by). */
const OPEN_SHARE = 0.05;
/** Even a very short interval stays visible. */
const MIN_SHARE = 0.02;

/**
 * Geometry of the status bar: widths follow the time differences, an open interval gets a fixed
 * small share and no interval is thinner than a sliver. Nothing here is a statistic.
 */
export function layoutTimeline(intervals: readonly StatusInterval[]): TimelineSegment[] {
  if (intervals.length === 0) {
    return [];
  }
  const openCount = intervals.filter((interval) => interval.calendarMinutes === null).length;
  const closedCount = intervals.length - openCount;
  const closedTotal = intervals.reduce((sum, item) => sum + (item.calendarMinutes ?? 0), 0);
  const closedRoom = Math.max(0, 1 - openCount * OPEN_SHARE);

  const shares = intervals.map((interval) => {
    const minutes = interval.calendarMinutes;
    let share: number;
    if (minutes === null) {
      share = OPEN_SHARE;
    } else if (closedTotal > 0) {
      share = (minutes / closedTotal) * closedRoom;
    } else {
      share = closedRoom / Math.max(1, closedCount);
    }
    return Math.max(share, MIN_SHARE);
  });
  const total = shares.reduce((sum, share) => sum + share, 0);

  let offset = 0;
  return intervals.map((interval, index) => {
    const width = (shares[index] / total) * 100;
    const segment = { interval, offsetPercent: offset, widthPercent: width };
    offset += width;
    return segment;
  });
}
