import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataQualityStore } from '../../../application/projects/data-quality.store';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { DataQualityReportComponent } from './data-quality-report.component';

/** `/admin/projects/:projectId/data-quality`: how much of the history can be used for forecasts. */
@Component({
  selector: 'app-data-quality-page',
  imports: [DataQualityReportComponent, PageHeaderComponent, TranslocoPipe],
  providers: [DataQualityStore],
  template: `
    <app-page-header [title]="'dataQuality.title' | transloco" [subtitle]="projectName()" />
    <app-data-quality-report />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataQualityPage {
  private readonly store = inject(DataQualityStore);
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
