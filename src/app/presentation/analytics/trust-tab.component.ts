import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TrustStore } from '../../application/analytics/trust.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { TRUST_PERIOD_OPTIONS } from '../../domain/analytics/trust-report';
import { formatPercent } from '../../domain/common/percent';
import { AnalyticsStateComponent } from './analytics-state.component';
import { TrustReportComponent } from './trust-report.component';

/**
 * The tab "can it be trusted": loads the report of the active project for the chosen window (again
 * when either changes) and shows it by state. Role does not limit it: any member may read it.
 */
@Component({
  selector: 'app-trust-tab',
  imports: [
    AnalyticsStateComponent,
    MatFormField,
    MatLabel,
    MatOption,
    MatSelect,
    TranslocoPipe,
    TrustReportComponent,
  ],
  template: `
    <div class="tab">
      <h2 class="heading">{{ 'analytics.trust.heading' | transloco }}</h2>
      <p class="intro">{{ intro() }}</p>

      <mat-form-field appearance="outline" class="period" subscriptSizing="dynamic">
        <mat-label>{{ 'analytics.trust.period.label' | transloco }}</mat-label>
        <mat-select
          [value]="store.months()"
          [aria-label]="'analytics.trust.period.label' | transloco"
          (selectionChange)="store.setMonths($event.value)"
        >
          @for (months of periods; track months) {
            <mat-option [value]="months">{{
              'analytics.trust.period.option' | transloco: { count: months }
            }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <app-analytics-state
        [state]="store.state()"
        [error]="store.error()"
        [emptyText]="'analytics.trust.empty' | transloco"
        [forbiddenText]="'analytics.states.forbidden' | transloco"
        (retry)="reload()"
      >
        @if (store.report(); as report) {
          <app-trust-report [report]="report" />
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

    .period {
      width: 220px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrustTabComponent {
  protected readonly store = inject(TrustStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly periods = TRUST_PERIOD_OPTIONS;

  /** The sentence with the expected coverage once the report is there; without it, the sentence alone. */
  protected readonly intro = computed(() => {
    const report = this.store.report();
    return report === null
      ? this.transloco.translate('analytics.trust.introShort')
      : this.transloco.translate('analytics.trust.intro', {
          percent: formatPercent(report.nominalCoverage),
        });
  });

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

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId);
    }
  }
}
