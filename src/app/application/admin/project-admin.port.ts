/** What only a team lead of a project can do to the project itself. */
export abstract class ProjectAdminPort {
  /**
   * Deletes the project with everything in it. It cannot be undone. The key is what the user
   * typed to confirm; it must never be logged.
   */
  abstract remove(projectId: string, confirmKey: string): Promise<void>;
}
