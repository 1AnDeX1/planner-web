import { ProjectRole } from './role';

/** The user's membership in one project. */
export interface Membership {
  readonly projectId: string;
  readonly projectName: string;
  readonly role: ProjectRole;
}

export function isTeamLead(membership: Membership | null): boolean {
  return membership?.role === 'teamLead';
}

/**
 * Whether a membership satisfies a role requirement of a route.
 * A team lead can do everything a developer can; `null` (no active project) satisfies nothing.
 */
export function hasRole(membership: Membership | null, required: ProjectRole): boolean {
  if (membership === null) {
    return false;
  }
  return required === 'teamLead' ? isTeamLead(membership) : true;
}
