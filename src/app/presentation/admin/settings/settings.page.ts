import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ProjectAdminStore } from '../../../application/admin/project-admin.store';
import { ConnectionsStore } from '../../../application/projects/connections.store';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { DeleteProjectData, DeleteProjectDialog } from './delete-project.dialog';
import { SkeletonComponent } from '../../shared/skeleton/skeleton.component';

/** `/admin/projects/:projectId/settings`: what the project is, and its deletion. */
@Component({
  selector: 'app-settings-page',
  imports: [
    SkeletonComponent,
    ErrorStateComponent,
    MatButton,
    MatIcon,
    PageHeaderComponent,
    TranslocoPipe,
  ],
  providers: [ProjectAdminStore],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly connections = inject(ConnectionsStore);
  protected readonly store = inject(ProjectAdminStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  /** The name of the connection when it is the user's own; connections are private to their owner. */
  protected readonly connectionName = computed(() => {
    const project = this.store.project();
    return project === null
      ? null
      : (this.connections.find(project.connectionId)?.displayName ?? null);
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
      void this.connections.load();
    }
  }

  protected trackerLabelKey(type: string): string {
    return `trackers.${type}`;
  }

  protected async openDelete(): Promise<void> {
    const project = this.store.project();
    const id = this.projectId();
    if (project === null || id === null) {
      return;
    }
    const data: DeleteProjectData = { projectId: id, name: project.name, key: project.externalKey };
    const reference = this.dialog.open(DeleteProjectDialog, {
      data,
      width: '520px',
      viewContainerRef: this.viewContainerRef,
    });
    if ((await firstValueFrom(reference.afterClosed())) !== true) {
      return;
    }
    this.snackBar.open(
      this.transloco.translate('projectSettings.deleted'),
      this.transloco.translate('common.close'),
      { duration: 6000 },
    );
    await this.router.navigateByUrl('/forecast');
  }
}
