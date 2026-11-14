import { AuthResult, Me } from '../../../domain/auth/credentials';
import { Membership } from '../../../domain/auth/membership';
import { ProjectRole } from '../../../domain/auth/role';
import { AuthResponse, MeDto, MembershipDto } from '../generated/api';

/** Unknown roles (a newer backend) get the least privilege. */
function mapRole(value: string): ProjectRole {
  return value === 'teamLead' ? 'teamLead' : 'developer';
}

function mapMembership(dto: MembershipDto): Membership {
  return { projectId: dto.projectId, projectName: dto.projectName, role: mapRole(dto.role) };
}

export function mapAuthResult(dto: AuthResponse): AuthResult {
  return {
    accessToken: dto.accessToken,
    user: { id: dto.user.id, displayName: dto.user.displayName },
  };
}

export function mapMe(dto: MeDto): Me {
  return {
    user: { id: dto.id, displayName: dto.displayName },
    memberships: dto.memberships.map(mapMembership),
  };
}
