import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StatusMappingStore } from '../../../application/projects/status-mapping.store';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { HasUnsavedChanges } from '../../shared/unsaved-changes.guard';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { StatusMappingEditorComponent } from './status-mapping-editor.component';

/** `/admin/projects/:projectId/statuses`: roles of the statuses of one project. */
@Component({
  selector: 'app-statuses-page',
  imports: [PageHeaderComponent, StatusMappingEditorComponent, TranslocoPipe],
  providers: [StatusMappingStore],
  template: `
    <app-page-header [title]="'statuses.title' | transloco" [subtitle]="projectName()" />
    <app-status-mapping-editor (retry)="load()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusesPage implements HasUnsavedChanges {
  private readonly store = inject(StatusMappingStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => this.load());
    });
    followActiveProject(this.projectId);
  }

  hasUnsavedChanges(): boolean {
    return this.store.dirty();
  }

  protected load(): void {
    const id = this.projectId();
    if (id !== null) {
      void this.store.load(id);
    }
  }
}
