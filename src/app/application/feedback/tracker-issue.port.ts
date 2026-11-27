import {
  CreatedTrackerIssue,
  IssueCreationAccess,
  TrackerIssueRequest,
} from '../../domain/feedback/tracker-issue';

/** Creating an issue of the tracker from a forecast. Every method rejects with `AppError`. */
export abstract class TrackerIssuePort {
  /** Whether the project allows it (any member may ask). */
  abstract getAccess(projectId: string): Promise<IssueCreationAccess>;
  /**
   * Creates the issue and links the forecast to it. Never repeat it by itself: after
   * `tracker.unavailable`, `tracker.bad_response` or `forecast.issue_created_not_linked` the issue
   * may exist (error-codes.md).
   */
  abstract create(
    projectId: string,
    forecastId: string,
    request: TrackerIssueRequest,
  ): Promise<CreatedTrackerIssue>;
}
