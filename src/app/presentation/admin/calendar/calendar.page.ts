import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalendarStore } from '../../../application/projects/calendar.store';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { HasUnsavedChanges } from '../../shared/unsaved-changes.guard';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { CalendarFormComponent } from './calendar-form.component';

/** `/admin/projects/:projectId/calendar`: working days, hours and holidays of one project. */
@Component({
  selector: 'app-calendar-page',
  imports: [CalendarFormComponent, PageHeaderComponent, TranslocoPipe],
  providers: [CalendarStore],
  template: `
    <app-page-header [title]="'calendar.title' | transloco" [subtitle]="projectName()" />
    <app-calendar-form (retry)="load()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarPage implements HasUnsavedChanges {
  private readonly store = inject(CalendarStore);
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
