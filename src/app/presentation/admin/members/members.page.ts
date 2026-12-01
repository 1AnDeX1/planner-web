import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect, MatSelectChange } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { MembersStore } from '../../../application/admin/members.store';
import { Member, canChangeRole } from '../../../domain/admin/member';
import { ProjectRole, isProjectRole } from '../../../domain/auth/role';
import { AppError } from '../../../domain/common/app-error';
import { formatDate } from '../../../domain/common/date-format';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog.component';
import { describeError } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { AddMemberDialog } from './add-member.dialog';
import { SkeletonComponent } from '../../shared/skeleton/skeleton.component';

const ROLES: readonly ProjectRole[] = ['developer', 'teamLead'];
const SNACKBAR_MS = 6000;

interface MemberRow {
  readonly member: Member;
  readonly addedText: string;
  readonly isSelf: boolean;
  /** The only team lead: the interface does not offer to lower or remove them (the server decides). */
  readonly lastLead: boolean;
  /** `null` when the list of tracker accounts could not be read. */
  readonly linked: boolean | null;
  readonly busy: boolean;
}

/** `/admin/projects/:projectId/members`: who is in the project and with which role. */
@Component({
  selector: 'app-members-page',
  imports: [
    SkeletonComponent,
    ErrorStateComponent,
    MatButton,
    MatIcon,
    MatOption,
    MatSelect,
    PageHeaderComponent,
    TranslocoPipe,
  ],
  providers: [MembersStore],
  templateUrl: './members.page.html',
  styleUrl: './members.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MembersPage {
  private readonly confirmDialog = inject(ConfirmDialog);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly viewContainerRef = inject(ViewContainerRef);
  protected readonly store = inject(MembersStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  protected readonly roles = ROLES;
  private readonly actionError = signal<AppError | null>(null);

  /** What the last command that failed says; it stays until the next command. */
  protected readonly actionMessage = computed(() => {
    const error = this.actionError();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  protected readonly rows = computed<readonly MemberRow[]>(() => {
    const members = this.store.members();
    const linked = this.store.linkedUserIds();
    const self = this.store.currentUserId();
    return members.map((member) => ({
      member,
      addedText: formatDate(member.addedAt),
      isSelf: member.userId === self,
      lastLead: this.store.isLast(member.userId),
      linked: linked === null ? null : linked.has(member.userId),
      busy: this.store.busyUserId() === member.userId,
    }));
  });

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => this.load());
    });
    followActiveProject(this.projectId);
  }

  protected load(): void {
    const id = this.projectId();
    if (id !== null) {
      void this.store.load(id);
    }
  }

  /** The role is offered when it is a change and does not take the last team lead (the server has the last word). */
  protected roleOffered(row: MemberRow, role: ProjectRole): boolean {
    return role === row.member.role || canChangeRole(this.store.members(), row.member.userId, role);
  }

  protected async openAdd(): Promise<void> {
    const reference = this.dialog.open(AddMemberDialog, {
      width: '440px',
      viewContainerRef: this.viewContainerRef,
    });
    const added = (await firstValueFrom(reference.afterClosed())) === true;
    if (added) {
      this.actionError.set(null);
      this.say('members.added');
    }
  }

  protected async changeRole(row: MemberRow, change: MatSelectChange): Promise<void> {
    const role: unknown = change.value;
    const revert = (): void => {
      change.source.value = row.member.role;
    };
    if (!isProjectRole(role) || role === row.member.role) {
      return;
    }
    if (row.isSelf && row.member.role === 'teamLead' && role !== 'teamLead') {
      const confirmed = await this.confirmDialog.confirm({
        titleKey: 'members.selfRoleDialog.title',
        messageKey: 'members.selfRoleDialog.message',
        confirmKey: 'members.selfRoleDialog.confirm',
      });
      if (!confirmed) {
        revert();
        return;
      }
    }
    this.actionError.set(null);
    const outcome = await this.store.changeRole(row.member.userId, role);
    if (!outcome.ok) {
      revert();
      this.actionError.set(outcome.error);
      return;
    }
    this.say('members.roleChanged');
    if (outcome.value.lostTeamLead) {
      this.say('members.lostLead');
      await this.router.navigateByUrl('/forecast');
    }
  }

  protected async remove(row: MemberRow): Promise<void> {
    const confirmed = await this.confirmDialog.confirm(
      row.isSelf
        ? {
            titleKey: 'members.leaveDialog.title',
            messageKey: 'members.leaveDialog.message',
            confirmKey: 'members.leaveDialog.confirm',
          }
        : {
            titleKey: 'members.removeDialog.title',
            messageKey: 'members.removeDialog.message',
            confirmKey: 'members.removeDialog.confirm',
            params: { name: row.member.displayName },
          },
    );
    if (!confirmed) {
      return;
    }
    this.actionError.set(null);
    const outcome = await this.store.remove(row.member.userId);
    if (!outcome.ok) {
      this.actionError.set(outcome.error);
      return;
    }
    if (outcome.value.own) {
      this.say('members.left');
      await this.router.navigateByUrl('/forecast');
    } else {
      this.say('members.removed');
    }
  }

  protected async revoke(row: MemberRow): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      titleKey: 'members.revokeDialog.title',
      messageKey: 'members.revokeDialog.message',
      confirmKey: 'members.revokeDialog.confirm',
      params: { name: row.member.displayName },
    });
    if (!confirmed) {
      return;
    }
    this.actionError.set(null);
    const outcome = await this.store.revokeLink(row.member.userId);
    if (outcome.ok) {
      this.say('members.revoked');
    } else {
      this.actionError.set(outcome.error);
    }
  }

  private say(key: string): void {
    this.snackBar.open(this.transloco.translate(key), this.transloco.translate('common.close'), {
      duration: SNACKBAR_MS,
    });
  }
}
