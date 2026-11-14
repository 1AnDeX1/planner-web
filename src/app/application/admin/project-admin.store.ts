import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { Project } from '../../domain/projects/project';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { ProjectContextStore } from '../projects/project-context.store';
import { ProjectsPort } from '../projects/projects.port';
import { ProjectAdminPort } from './project-admin.port';

/** The project being administered (read only) and its deletion. */
@Injectable()
export class ProjectAdminStore {
  private readonly projects = inject(ProjectsPort);
  private readonly port = inject(ProjectAdminPort);
  private readonly session = inject(SessionStore);
  private readonly context = inject(ProjectContextStore);
  private requestCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly projectState = signal<Project | null>(null);
  private readonly removingState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly project = this.projectState.asReadonly();
  readonly removing = this.removingState.asReadonly();

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    try {
      const project = await this.projects.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.projectState.set(project);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /**
   * Deletes the project. On success the memberships are loaded again (the project is gone from
   * them even when that fails) and the active project falls back to another one, or to none.
   * On failure nothing changes. `confirmKey` is sent as it is and never kept or logged.
   */
  async remove(projectId: string, confirmKey: string): Promise<Outcome<null>> {
    this.removingState.set(true);
    try {
      await this.port.remove(projectId, confirmKey);
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.removingState.set(false);
    }
    try {
      await this.session.reloadMemberships();
    } catch {
      this.session.forgetProject(projectId);
    }
    const next = this.context.activeProjectId();
    if (next !== null) {
      // Writes the project the user falls back to over the id of the deleted one.
      this.context.setActive(next);
    }
    this.projectState.set(null);
    return { ok: true, value: null };
  }
}
