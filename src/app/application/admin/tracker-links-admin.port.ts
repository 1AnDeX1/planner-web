/** Tracker accounts the members of a project confirmed (a team lead sees who, never the account). */
export abstract class TrackerLinksAdminPort {
  /** Ids of the members that have a confirmed tracker account in this project. */
  abstract list(projectId: string): Promise<readonly string[]>;
  /** Takes the claim of a member away; the account can then be claimed by its real owner. */
  abstract revoke(projectId: string, userId: string): Promise<void>;
}
