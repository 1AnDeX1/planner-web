import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TeamReviewStore } from '../../application/analytics/team-review.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { isTeamLead } from '../../domain/auth/membership';
import { formatPercent } from '../../domain/common/percent';
import { AnalyticsStateComponent } from './analytics-state.component';

const numberFormat = new Intl.NumberFormat('uk-UA');

/**
 * The tab "the system against the estimate", for a team lead: how far P50 and the original estimate
 * were from the real time on completed issues, and how often P50 was closer. It speaks about issues,
 * never about people. For anyone else the server is not asked.
 */
@Component({
  selector: 'app-versus-tab',
  imports: [AnalyticsStateComponent, TranslocoPipe],
  template: `
    <div class="tab">
      <h2 class="heading">{{ 'analytics.versus.heading' | transloco }}</h2>
      <p class="intro">{{ 'analytics.versus.intro' | transloco }}</p>

      <app-analytics-state
        [state]="store.comparison.state()"
        [error]="store.comparison.error()"
        [emptyText]="'analytics.versus.empty' | transloco"
        [insufficientText]="'analytics.versus.insufficient' | transloco"
        [forbiddenText]="'analytics.states.forbiddenLead' | transloco"
        (retry)="reload()"
      >
        @if (view(); as shown) {
          @if (shown.figures; as figures) {
            <dl class="tiles">
              <div class="tile">
                <dt>{{ 'analytics.versus.system' | transloco }}</dt>
                <dd>{{ figures.system }}</dd>
              </div>
              <div class="tile">
                <dt>{{ 'analytics.versus.human' | transloco }}</dt>
                <dd>{{ figures.human }}</dd>
              </div>
              <div class="tile">
                <dt>{{ 'analytics.versus.closer' | transloco }}</dt>
                <dd>{{ figures.closer }}</dd>
              </div>
            </dl>
            <p class="intro">{{ 'analytics.versus.errorNote' | transloco }}</p>
          } @else {
            <p class="intro" role="status">{{ 'analytics.versus.insufficient' | transloco }}</p>
          }
          @if (shown.counts; as counts) {
            <p data-test="versus-counts">{{ 'analytics.versus.counts' | transloco: counts }}</p>
          }
          <p class="intro">{{ 'analytics.versus.limits' | transloco }}</p>
        }
      </app-analytics-state>
    </div>
  `,
  styles: `
    .tiles {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin: 0 0 12px;
    }

    .tile {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 260px;
      padding: 16px 20px;
      border: 1px solid var(--pl-border);
      border-radius: var(--pl-radius-tile);
      background: var(--pl-surface);
    }

    dt {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
    }

    dd {
      margin: auto 0 0;
      font: var(--mat-sys-headline-medium);
    }
  `,
  styleUrl: './tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VersusTabComponent {
  protected readonly store = inject(TeamReviewStore);
  private readonly projects = inject(ProjectContextStore);

  private readonly lead = computed(() => isTeamLead(this.projects.activeMembership()));

  protected readonly view = computed(() => {
    const report = this.store.comparison.report();
    if (report === null) {
      return null;
    }
    const { counts, figures } = report;
    return {
      counts:
        counts === null
          ? null
          : {
              sample: numberFormat.format(counts.sampleSize),
              compared: numberFormat.format(counts.compared),
              refused: numberFormat.format(counts.refused),
            },
      figures:
        figures === null
          ? null
          : {
              system: formatPercent(figures.systemMedianRelativeError),
              human: formatPercent(figures.humanMedianRelativeError),
              closer: formatPercent(figures.systemCloserShare),
            },
    };
  });

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      const lead = this.lead();
      untracked(() => {
        if (projectId === null) {
          this.store.reset();
        } else {
          void this.store.loadComparison(projectId, lead);
        }
      });
    });
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.loadComparison(projectId, this.lead());
    }
  }
}
