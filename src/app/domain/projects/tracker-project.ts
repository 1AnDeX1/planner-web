/**
 * A project in the tracker. Only what identifies the project: no people, no other details.
 * `externalId` is what creating a project asks for; `key` and `name` are for showing.
 */
export interface TrackerProject {
  readonly externalId: string;
  readonly key: string;
  readonly name: string;
  /** A project of this connection is already linked: it cannot be created again. */
  readonly alreadyLinked: boolean;
}

/** Client-side filter of the list by key or name (case-insensitive). */
export function filterTrackerProjects(
  projects: readonly TrackerProject[],
  query: string,
): readonly TrackerProject[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return projects;
  }
  return projects.filter(
    (item) => item.key.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle),
  );
}
