import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SyncStore } from '../../../application/projects/sync.store';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { SyncPanelComponent } from './sync-panel.component';

/** `/admin/projects/:projectId/sync`: start an import, follow it, see the latest runs. */
@Component({
  selector: 'app-sync-page',
  imports: [PageHeaderComponent, SyncPanelComponent, TranslocoPipe],
  providers: [SyncStore],
  template: `
    <app-page-header [title]="'sync.title' | transloco" [subtitle]="projectName()" />
    <app-sync-panel />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncPage {
  private readonly store = inject(SyncStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  constructor() {
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => void this.store.load(id));
      }
    });
    followActiveProject(this.projectId);
  }
}
