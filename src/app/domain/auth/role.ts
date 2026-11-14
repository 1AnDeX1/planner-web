/** Role of a user inside one project (contract: `ProjectRole`). */
export type ProjectRole = 'teamLead' | 'developer';

export function isProjectRole(value: unknown): value is ProjectRole {
  return value === 'teamLead' || value === 'developer';
}
