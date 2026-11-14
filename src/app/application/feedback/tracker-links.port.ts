import { TrackerAccountCandidate, TrackerLinkStatus } from '../../domain/feedback/tracker-link';

/**
 * The user's own confirmation of which tracker account is theirs, per project. Every method
 * rejects with `AppError`. Nothing here takes a user: the API reads the user from the token.
 */
export abstract class TrackerLinksPort {
  abstract getStatus(projectId: string): Promise<TrackerLinkStatus>;
  /**
   * People of the tracker whose name contains `query`, to pick oneself from. The names are
   * passed on and must not be kept.
   */
  abstract searchCandidates(
    projectId: string,
    query: string,
  ): Promise<readonly TrackerAccountCandidate[]>;
  /** Rejects with `tracker_link.account_taken` (409) and `validation.failed` (`bot_account`). */
  abstract claim(projectId: string, accountId: string): Promise<TrackerLinkStatus>;
  abstract revoke(projectId: string): Promise<void>;
}
