import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SyncScheduleStore } from '../../../application/projects/sync-schedule.store';
import { SyncStore } from '../../../application/projects/sync.store';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { SyncPanelComponent } from './sync-panel.component';
import { SyncScheduleComponent } from './sync-schedule.component';

/**
 * `/admin/projects/:projectId/sync`: the schedule of the imports, starting one by hand, following
 * it and the latest runs.
 */
@Component({
  selector: 'app-sync-page',
  imports: [PageHeaderComponent, SyncPanelComponent, SyncScheduleComponent, TranslocoPipe],
  providers: [SyncStore, SyncScheduleStore],
  template: `
    <app-page-header [title]="'sync.title' | transloco" [subtitle]="projectName()" />
    <app-sync-schedule />
    <app-sync-panel />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncPage {
  private readonly store = inject(SyncStore);
  private readonly schedule = inject(SyncScheduleStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  constructor() {
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => {
          void this.store.load(id);
          void this.schedule.load(id);
        });
      }
    });
    // A finished run changes the last success, the failures and a suspension.
    effect(() => {
      if (this.store.finished() !== null) {
        untracked(() => void this.schedule.refresh());
      }
    });
    followActiveProject(this.projectId);
  }
}
