import { IssueDetails, IssueSearchItem } from '../../domain/forecasts/issue';

/** Completed issues of a project, as candidates for an analog. Every method rejects with `AppError`. */
export abstract class IssuesPort {
  /** Issues whose key starts with `query` or whose name contains it, the exact key first. */
  abstract search(
    projectId: string,
    query: string,
    limit: number,
  ): Promise<readonly IssueSearchItem[]>;
  /** Rejects with `issue.not_found` (404) for an issue that is missing or not usable as an analog. */
  abstract get(projectId: string, issueId: string): Promise<IssueDetails>;
}
