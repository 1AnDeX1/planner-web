import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MembersPort } from '../../../application/admin/members.port';
import { Member } from '../../../domain/admin/member';
import { ProjectRole } from '../../../domain/auth/role';
import { AddMemberRequest, ChangeMemberRoleRequest, MembersClient } from '../generated/api';
import { mapMember } from './admin.mapper';

@Injectable()
export class MembersAdapter extends MembersPort {
  private readonly client = inject(MembersClient);

  override async list(projectId: string): Promise<readonly Member[]> {
    return (await firstValueFrom(this.client.listMembers(projectId))).map(mapMember);
  }

  override async add(projectId: string, email: string, role: ProjectRole): Promise<Member> {
    const body = AddMemberRequest.fromJS({ email, role });
    return mapMember(await firstValueFrom(this.client.addMember(projectId, body)));
  }

  override async changeRole(projectId: string, userId: string, role: ProjectRole): Promise<Member> {
    const body = ChangeMemberRoleRequest.fromJS({ role });
    return mapMember(await firstValueFrom(this.client.changeMemberRole(projectId, userId, body)));
  }

  override async remove(projectId: string, userId: string): Promise<void> {
    await firstValueFrom(this.client.removeMember(projectId, userId));
  }
}
