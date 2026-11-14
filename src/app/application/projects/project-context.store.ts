import { Injectable, computed, inject, signal } from '@angular/core';
import { Membership } from '../../domain/auth/membership';
import { SessionStore } from '../auth/session.store';
import { ActiveProjectStoragePort } from './active-project-storage.port';

/**
 * The project the user is working in. The choice is remembered (id only), and it always refers
 * to an existing membership: a stale id falls back to the first project, none gives `null`.
 */
@Injectable({ providedIn: 'root' })
export class ProjectContextStore {
  private readonly session = inject(SessionStore);
  private readonly storage = inject(ActiveProjectStoragePort);

  private readonly chosenId = signal<string | null>(this.storage.read());

  readonly activeMembership = computed<Membership | null>(() => {
    const memberships = this.session.memberships();
    const chosen = this.chosenId();
    return memberships.find((item) => item.projectId === chosen) ?? memberships[0] ?? null;
  });

  readonly activeProjectId = computed<string | null>(
    () => this.activeMembership()?.projectId ?? null,
  );

  /** Ignores an id the user is not a member of. */
  setActive(projectId: string): void {
    if (!this.session.memberships().some((item) => item.projectId === projectId)) {
      return;
    }
    this.chosenId.set(projectId);
    this.storage.write(projectId);
  }
}
