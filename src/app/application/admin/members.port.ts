import { Member } from '../../domain/admin/member';
import { ProjectRole } from '../../domain/auth/role';

/** Members of one project (team leads only; the list carries e-mail addresses). Rejects with `AppError`. */
export abstract class MembersPort {
  abstract list(projectId: string): Promise<readonly Member[]>;
  /** Access is given by e-mail to a registered user: `member.user_not_found`, `member.already_exists`. */
  abstract add(projectId: string, email: string, role: ProjectRole): Promise<Member>;
  /** `member.last_team_lead` when it would leave the project without a team lead. */
  abstract changeRole(projectId: string, userId: string, role: ProjectRole): Promise<Member>;
  abstract remove(projectId: string, userId: string): Promise<void>;
}
