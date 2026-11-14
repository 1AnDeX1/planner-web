import { Injectable, computed, inject, signal } from '@angular/core';
import { Member, isLastTeamLead, replaceMember, sortMembers } from '../../domain/admin/member';
import { isTeamLead } from '../../domain/auth/membership';
import { ProjectRole } from '../../domain/auth/role';
import { AppError, asAppError } from '../../domain/common/app-error';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { MembersPort } from './members.port';
import { TrackerLinksAdminPort } from './tracker-links-admin.port';

/** What a change did to the signed-in user, when it was a change to their own membership. */
export interface MemberChange {
  /** The change was to the user's own membership. */
  readonly own: boolean;
  /** The user is no longer a team lead of this project (they lowered or removed themselves). */
  readonly lostTeamLead: boolean;
}

/**
 * The members of one project and the confirmed tracker accounts, for a team lead. The e-mail
 * addresses stay in memory: they are not logged, stored or put in an address.
 */
@Injectable()
export class MembersStore {
  private readonly port = inject(MembersPort);
  private readonly links = inject(TrackerLinksAdminPort);
  private readonly session = inject(SessionStore);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly membersState = signal<readonly Member[]>([]);
  private readonly linkedState = signal<ReadonlySet<string> | null>(null);
  private readonly busyState = signal<string | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly members = this.membersState.asReadonly();
  /** Members with a confirmed tracker account; `null` when the list could not be read. */
  readonly linkedUserIds = this.linkedState.asReadonly();
  /** The user a command is running for (their row is disabled meanwhile). */
  readonly busyUserId = this.busyState.asReadonly();

  readonly currentUserId = computed(() => this.session.user()?.id ?? null);

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.statusState.set('loading');
    this.errorState.set(null);
    const [members, links] = await Promise.allSettled([
      this.port.list(projectId),
      this.links.list(projectId),
    ]);
    if (requestId !== this.requestCounter) {
      return;
    }
    if (members.status === 'rejected') {
      this.errorState.set(asAppError(members.reason));
      this.statusState.set('error');
      return;
    }
    this.membersState.set(sortMembers(members.value));
    this.linkedState.set(links.status === 'fulfilled' ? new Set(links.value) : null);
    this.statusState.set('ready');
  }

  /** The user is the only team lead (a hint; the server decides). */
  isLast(userId: string): boolean {
    return isLastTeamLead(this.membersState(), userId);
  }

  async add(email: string, role: ProjectRole): Promise<Outcome<Member>> {
    const projectId = this.projectId;
    if (projectId === null) {
      return { ok: false, error: asAppError(null) };
    }
    try {
      const member = await this.port.add(projectId, email.trim(), role);
      this.membersState.update((items) => sortMembers([...items, member]));
      return { ok: true, value: member };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    }
  }

  /**
   * Changes a role. After the user's own role changed the memberships are loaded again, so the
   * menu and the guards agree with the server; `lostTeamLead` tells the page to leave.
   */
  async changeRole(userId: string, role: ProjectRole): Promise<Outcome<MemberChange>> {
    const projectId = this.projectId;
    if (projectId === null) {
      return { ok: false, error: asAppError(null) };
    }
    this.busyState.set(userId);
    try {
      const member = await this.port.changeRole(projectId, userId, role);
      this.membersState.update((items) => sortMembers(replaceMember(items, member)));
      const own = userId === this.currentUserId();
      if (!own) {
        return { ok: true, value: { own, lostTeamLead: false } };
      }
      const refreshed = await this.refreshMemberships();
      const membership = this.session.memberships().find((item) => item.projectId === projectId);
      // When the list could not be reloaded the role the server just confirmed is the answer.
      const lostTeamLead = refreshed
        ? membership === undefined || !isTeamLead(membership)
        : role !== 'teamLead';
      return { ok: true, value: { own, lostTeamLead } };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.busyState.set(null);
    }
  }

  /** Removes a member. Removing oneself ends the access to this project. */
  async remove(userId: string): Promise<Outcome<MemberChange>> {
    const projectId = this.projectId;
    if (projectId === null) {
      return { ok: false, error: asAppError(null) };
    }
    this.busyState.set(userId);
    try {
      await this.port.remove(projectId, userId);
      this.membersState.update((items) => items.filter((item) => item.userId !== userId));
      const own = userId === this.currentUserId();
      if (own) {
        await this.refreshMemberships();
        this.session.forgetProject(projectId);
      }
      return { ok: true, value: { own, lostTeamLead: own } };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.busyState.set(null);
    }
  }

  /** Takes the confirmed tracker account of a member away. */
  async revokeLink(userId: string): Promise<Outcome<null>> {
    const projectId = this.projectId;
    if (projectId === null) {
      return { ok: false, error: asAppError(null) };
    }
    this.busyState.set(userId);
    try {
      await this.links.revoke(projectId, userId);
      this.linkedState.update((ids) => {
        if (ids === null) {
          return ids;
        }
        const next = new Set(ids);
        next.delete(userId);
        return next;
      });
      return { ok: true, value: null };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.busyState.set(null);
    }
  }

  /** Whether the memberships were reloaded; a failure is not an error: the change is made. */
  private async refreshMemberships(): Promise<boolean> {
    try {
      await this.session.reloadMemberships();
      return true;
    } catch {
      return false;
    }
  }
}
