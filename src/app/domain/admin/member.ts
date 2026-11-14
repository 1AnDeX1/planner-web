import { ProjectRole } from '../auth/role';

/** A member of a project as a team lead sees it (the e-mail is shown to team leads only). */
export interface Member {
  readonly userId: string;
  readonly displayName: string;
  readonly email: string;
  readonly role: ProjectRole;
  readonly addedAt: Date;
}

export function teamLeadCount(members: readonly Member[]): number {
  return members.filter((member) => member.role === 'teamLead').length;
}

/**
 * Whether this member is the only team lead of the project. Only a hint for the interface: the
 * server decides (`member.last_team_lead`).
 */
export function isLastTeamLead(members: readonly Member[], userId: string): boolean {
  const member = members.find((item) => item.userId === userId);
  return member?.role === 'teamLead' && teamLeadCount(members) === 1;
}

/**
 * Whether the interface offers this role change: it must be a change, and it must not take the
 * role of the last team lead. The server has the last word.
 */
export function canChangeRole(
  members: readonly Member[],
  userId: string,
  role: ProjectRole,
): boolean {
  const member = members.find((item) => item.userId === userId);
  if (member === undefined || member.role === role) {
    return false;
  }
  return !(role !== 'teamLead' && isLastTeamLead(members, userId));
}

/** Replaces one member by the answer of the server; the order of the list is kept. */
export function replaceMember(members: readonly Member[], updated: Member): readonly Member[] {
  return members.map((member) => (member.userId === updated.userId ? updated : member));
}

/** Team leads first, then by name: the order the server uses. */
export function sortMembers(members: readonly Member[]): readonly Member[] {
  return [...members].sort((left, right) => {
    if (left.role !== right.role) {
      return left.role === 'teamLead' ? -1 : 1;
    }
    return left.displayName.localeCompare(right.displayName, 'uk');
  });
}
