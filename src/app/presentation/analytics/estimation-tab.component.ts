import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { EstimationStore } from '../../application/analytics/estimation.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { ESTIMATION_GROUP_BY, EstimationGroupBy } from '../../domain/analytics/estimation-report';
import { AnalyticsStateComponent } from './analytics-state.component';
import { EstimationReportComponent } from './estimation-report.component';

/**
 * The tab "estimation in the team": loads the report of the active project for the chosen grouping
 * and shows it by state. Only a team lead may read it: for anyone else the API answers 403, which
 * is shown as the state "not available for your role" without leaving the page.
 */
@Component({
  selector: 'app-estimation-tab',
  imports: [
    AnalyticsStateComponent,
    EstimationReportComponent,
    MatButtonToggle,
    MatButtonToggleGroup,
    TranslocoPipe,
  ],
  template: `
    <div class="tab">
      <h2 class="heading">{{ 'analytics.estimation.heading' | transloco }}</h2>
      <p class="intro">{{ 'analytics.estimation.intro' | transloco }}</p>

      <mat-button-toggle-group
        class="group-by"
        [value]="store.groupBy()"
        [aria-label]="'analytics.estimation.groupBy.label' | transloco"
        (change)="choose($event.value)"
      >
        @for (option of options; track option) {
          <mat-button-toggle [value]="option">{{
            'analytics.estimation.groupBy.' + option | transloco
          }}</mat-button-toggle>
        }
      </mat-button-toggle-group>

      <app-analytics-state
        [state]="store.state()"
        [error]="store.error()"
        [emptyText]="'analytics.estimation.empty' | transloco"
        [forbiddenText]="forbiddenText()"
        (retry)="reload()"
      >
        @if (store.report(); as report) {
          <app-estimation-report [report]="report" />
        }
      </app-analytics-state>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .tab {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .heading {
      margin: 0;
      font: var(--mat-sys-title-large);
    }

    .intro {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }

    .group-by {
      width: fit-content;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimationTabComponent {
  protected readonly store = inject(EstimationStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly options = ESTIMATION_GROUP_BY;

  protected readonly forbiddenText = computed(
    () =>
      `${this.transloco.translate('analytics.states.forbidden')} ${this.transloco.translate('analytics.states.forbiddenEstimation')}`,
  );

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId === null) {
          this.store.reset();
        } else {
          void this.store.load(projectId);
        }
      });
    });
  }

  protected choose(groupBy: EstimationGroupBy): void {
    void this.store.setGroupBy(groupBy);
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId);
    }
  }
}
