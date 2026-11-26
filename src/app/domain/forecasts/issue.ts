import { TargetSource } from './forecast';

/** A hit of the search for an issue to add as an analog. */
export interface IssueSearchItem {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly issueType: string;
  readonly completedAt: Date;
  readonly targetMinutes: number;
  readonly targetSource: TargetSource;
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
  /** The logged time, when there is one. */
  readonly timeSpentMinutes: number | null;
  readonly targetMinutes: number;
  readonly targetSource: TargetSource;
  readonly createdAt: Date;
  readonly completedAt: Date;
  readonly url: string;
}
