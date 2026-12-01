import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalibrationStore } from '../../application/analytics/calibration.store';
import { AccuracyStore } from '../../application/feedback/accuracy.store';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';
import { AnalyticsStateComponent } from './analytics-state.component';
import { CalibrationReportComponent } from './calibration-report.component';
import { PersonalCalibrationComponent } from './personal-calibration.component';
import { TypeAccuracyComponent } from './type-accuracy.component';

/**
 * The tab "calibration", open to any member: how the facts of the project compare with the medians,
 * the hits by type, and the user's own forecasts against their facts. The three load on their own.
 */
@Component({
  selector: 'app-calibration-tab',
  imports: [
    AnalyticsStateComponent,
    CalibrationReportComponent,
    ErrorStateComponent,
    PersonalCalibrationComponent,
    SkeletonComponent,
    TranslocoPipe,
    TypeAccuracyComponent,
  ],
  template: `
    <div class="tab">
      <h2 class="heading">{{ 'analytics.calibration.heading' | transloco }}</h2>
      <p class="intro">{{ 'analytics.calibration.intro' | transloco }}</p>

      <app-analytics-state
        [state]="store.calibration.state()"
        [error]="store.calibration.error()"
        [emptyText]="'analytics.calibration.empty' | transloco"
        [forbiddenText]="'analytics.states.forbidden' | transloco"
        (retry)="reloadCalibration()"
      >
        @if (store.calibration.report(); as report) {
          <app-calibration-report [report]="report" />
        }
      </app-analytics-state>

      <section aria-labelledby="by-type-title">
        <h2 id="by-type-title" class="section-title">
          {{ 'analytics.byType.title' | transloco }}
        </h2>
        <app-analytics-state
          [state]="store.byType.state()"
          [error]="store.byType.error()"
          [emptyText]="'analytics.byType.empty' | transloco"
          [forbiddenText]="'analytics.states.forbidden' | transloco"
          (retry)="reloadByType()"
        >
          @if (store.byType.report(); as report) {
            <app-type-accuracy [report]="report" />
          }
        </app-analytics-state>
      </section>

      <section aria-labelledby="personal-title">
        <h2 id="personal-title" class="section-title">
          {{ 'analytics.personal.title' | transloco }}
        </h2>
        @switch (accuracy.status()) {
          @case ('ready') {
            @if (accuracy.profile(); as profile) {
              <app-personal-calibration
                [points]="profile.points"
                [unit]="forecasts.unit()"
                [workdayMinutes]="forecasts.workday().minutes"
              />
            }
          }
          @case ('error') {
            <app-error-state [error]="accuracy.error()" (retry)="reloadPersonal()" />
          }
          @default {
            <app-skeleton />
          }
        }
      </section>
    </div>
  `,
  styleUrl: './tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationTabComponent {
  protected readonly store = inject(CalibrationStore);
  protected readonly accuracy = inject(AccuracyStore);
  protected readonly forecasts = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId === null) {
          this.store.reset();
          this.accuracy.reset();
        } else {
          void this.store.loadCalibration(projectId);
          void this.store.loadByType(projectId);
          void this.accuracy.get(projectId, true);
          void this.forecasts.prepareWorkday(projectId);
        }
      });
    });
  }

  protected reloadCalibration(): void {
    this.withProject((id) => void this.store.loadCalibration(id));
  }

  protected reloadByType(): void {
    this.withProject((id) => void this.store.loadByType(id));
  }

  protected reloadPersonal(): void {
    this.withProject((id) => void this.accuracy.get(id, true));
  }

  private withProject(action: (projectId: string) => void): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      action(projectId);
    }
  }
}
