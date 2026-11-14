/** How a status counts towards active time (contract: `StatusRole`). */
export type StatusRole = 'inWork' | 'waiting' | 'notCounted';

export const STATUS_ROLES: readonly StatusRole[] = ['inWork', 'waiting', 'notCounted'];

/** `auto`: the system's suggestion nobody has confirmed; `confirmed`: a team lead chose it. */
export type RoleSource = 'auto' | 'confirmed';

export type TrackerCategory = 'toDo' | 'inProgress' | 'done' | 'unknown';

export interface ProjectStatus {
  readonly id: string;
  readonly externalStatusId: string;
  readonly name: string;
  readonly trackerCategory: TrackerCategory;
  readonly role: StatusRole;
  readonly roleSource: RoleSource;
  readonly suggestedRole: StatusRole;
  readonly inWorkflow: boolean;
  readonly position: number | null;
}

/** The working copy of the statuses; every function returns a new one. */
export type StatusDraft = readonly ProjectStatus[];

/** One entry of the save request: only a changed status is sent. */
export interface StatusRoleChange {
  readonly statusId: string;
  readonly role: StatusRole;
}

/** Hints are codes for i18n; they only warn, the server decides what is valid. */
export type StatusHint = 'noInWork' | 'unconfirmed';

export function isStatusRole(value: unknown): value is StatusRole {
  return value === 'inWork' || value === 'waiting' || value === 'notCounted';
}

/** The user picks a role for a status; a chosen role counts as confirmed. */
export function setRole(draft: StatusDraft, statusId: string, role: StatusRole): StatusDraft {
  return draft.map((item) =>
    item.id === statusId ? { ...item, role, roleSource: 'confirmed' } : item,
  );
}

/** Dragging a status to a column is the same change as choosing the role in the table. */
export function moveStatus(draft: StatusDraft, statusId: string, toRole: StatusRole): StatusDraft {
  return setRole(draft, statusId, toRole);
}

/** Accepts the suggested role of every status nobody has confirmed. */
export function confirmAll(draft: StatusDraft): StatusDraft {
  return draft.map((item) =>
    item.roleSource === 'auto' ? { ...item, roleSource: 'confirmed' } : item,
  );
}

/** Statuses whose role is still the system's suggestion. */
export function unconfirmed(draft: StatusDraft): StatusDraft {
  return draft.filter((item) => item.roleSource === 'auto');
}

function sameState(a: ProjectStatus | undefined, b: ProjectStatus): boolean {
  return a !== undefined && a.role === b.role && a.roleSource === b.roleSource;
}

/** The statuses that differ from the saved ones (by role or by confirmation). */
export function changedStatuses(saved: StatusDraft, draft: StatusDraft): StatusDraft {
  const byId = new Map(saved.map((item) => [item.id, item]));
  return draft.filter((item) => !sameState(byId.get(item.id), item));
}

export function isDirty(saved: StatusDraft, draft: StatusDraft): boolean {
  return changedStatuses(saved, draft).length > 0;
}

/** The request of "save": role changes of the changed statuses only. */
export function toRoleChanges(saved: StatusDraft, draft: StatusDraft): readonly StatusRoleChange[] {
  return changedStatuses(saved, draft).map((item) => ({ statusId: item.id, role: item.role }));
}

export function hints(draft: StatusDraft): readonly StatusHint[] {
  const result: StatusHint[] = [];
  if (draft.length > 0 && !draft.some((item) => item.role === 'inWork')) {
    result.push('noInWork');
  }
  if (unconfirmed(draft).length > 0) {
    result.push('unconfirmed');
  }
  return result;
}

/** Statuses of one role, in the order of the workflow (`position`, then name). */
export function statusesOfRole(draft: StatusDraft, role: StatusRole): StatusDraft {
  return draft
    .filter((item) => item.role === role)
    .sort(
      (a, b) =>
        (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    );
}
