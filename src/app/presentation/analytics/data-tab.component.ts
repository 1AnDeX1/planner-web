import { KeepUnitsPipe } from '../shared/keep-units.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TeamReviewStore } from '../../application/analytics/team-review.store';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { TimeSpread, TypeRefusals } from '../../domain/analytics/data-coverage-report';
import { isTeamLead } from '../../domain/auth/membership';
import { formatPercent } from '../../domain/common/percent';
import { DurationText } from '../shared/duration-text';
import { AnalyticsStateComponent } from './analytics-state.component';

const numberFormat = new Intl.NumberFormat('uk-UA');

interface TimeCells {
  readonly median: string;
  readonly spread: string;
}

interface RefusalCells {
  readonly count: string;
  readonly share: string;
  readonly reasons: readonly string[];
}

/**
 * The tab "data", for a team lead: per issue type, how many usable issues there are, their typical
 * time and its spread, and how often forecasts of the type were refused and why. A withheld part of
 * a row says so in words and shows no number. For anyone else the server is not asked.
 */
@Component({
  selector: 'app-data-tab',
  imports: [KeepUnitsPipe, AnalyticsStateComponent, TranslocoPipe],
  template: `
    <div class="tab">
      <h2 class="heading">{{ 'analytics.data.heading' | transloco }}</h2>
      <p class="intro">{{ 'analytics.data.intro' | transloco }}</p>

      <app-analytics-state
        [state]="store.coverage.state()"
        [error]="store.coverage.error()"
        [emptyText]="'analytics.data.empty' | transloco"
        [forbiddenText]="'analytics.states.forbiddenLead' | transloco"
        (retry)="reload()"
      >
        <div class="scroll">
          <table data-test="coverage-table">
            <caption class="visually-hidden">
              {{
                'analytics.data.heading' | transloco
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ 'analytics.data.table.type' | transloco }}</th>
                <th scope="col" class="number">
                  {{ 'analytics.data.table.eligible' | transloco }}
                </th>
                <th scope="col">{{ 'analytics.data.table.median' | transloco }}</th>
                <th scope="col">{{ 'analytics.data.table.spread' | transloco }}</th>
                <th scope="col" class="number">
                  {{ 'analytics.data.table.forecasts' | transloco }}
                </th>
                <th scope="col" class="number">
                  {{ 'analytics.data.table.refused' | transloco }}
                </th>
                <th scope="col">{{ 'analytics.data.table.reasons' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.type) {
                <tr>
                  <th scope="row">{{ row.type }}</th>
                  <td class="number">{{ row.eligible }}</td>
                  @if (row.time; as time) {
                    <td>{{ time.median | keepUnits }}</td>
                    <td>{{ time.spread | keepUnits }}</td>
                  } @else {
                    <td class="words" colspan="2">{{ row.timeText }}</td>
                  }
                  @if (row.refusals; as refusals) {
                    <td class="number">{{ refusals.count }}</td>
                    <td class="number">{{ refusals.share }}</td>
                    <td>
                      @for (reason of refusals.reasons; track reason) {
                        <div>{{ reason }}</div>
                      } @empty {
                        {{ 'analytics.data.noRefusals' | transloco }}
                      }
                    </td>
                  } @else {
                    <td class="words" colspan="3">{{ row.refusalsText }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="intro note">{{ 'analytics.data.note' | transloco }}</p>
      </app-analytics-state>
    </div>
  `,
  styles: `
    .scroll {
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th,
    td {
      padding: 12px 12px 12px 0;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid var(--pl-line);
      font-weight: 400;
    }

    thead th {
      color: var(--pl-text-muted);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .number {
      text-align: right;
      padding-right: 20px;
    }

    .words {
      font-style: italic;
      color: var(--mat-sys-on-surface-variant);
    }

    .note {
      margin-top: 12px;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
  styleUrl: './tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTabComponent {
  protected readonly store = inject(TeamReviewStore);
  private readonly forecasts = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);

  private readonly lead = computed(() => isTeamLead(this.projects.activeMembership()));

  protected readonly rows = computed(() =>
    (this.store.coverage.report()?.types ?? []).map((item) => ({
      type: item.type,
      eligible: numberFormat.format(item.eligibleCount),
      time: this.time(item.time),
      timeText: this.words(item.time.kind, 'analytics.data.noTime'),
      refusals: this.refusals(item.refusals),
      refusalsText: this.words(item.refusals.kind, 'analytics.data.noForecasts'),
    })),
  );

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      const lead = this.lead();
      untracked(() => {
        if (projectId === null) {
          this.store.reset();
        } else {
          void this.store.loadCoverage(projectId, lead);
          void this.forecasts.prepareWorkday(projectId);
        }
      });
    });
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.loadCoverage(projectId, this.lead());
    }
  }

  private words(kind: 'hidden' | 'none' | 'shown', noneKey: string): string {
    return this.transloco.translate(kind === 'hidden' ? 'analytics.hidden.label' : noneKey);
  }

  private time(spread: TimeSpread): TimeCells | null {
    if (spread.kind !== 'shown') {
      return null;
    }
    const text = (minutes: number): string =>
      this.durations.format(minutes, this.forecasts.unit(), this.forecasts.workday().minutes);
    return {
      median: text(spread.medianMinutes),
      spread: this.transloco.translate('analytics.data.spread', {
        from: text(spread.lowerQuartileMinutes),
        to: text(spread.upperQuartileMinutes),
        range: text(spread.interquartileRangeMinutes),
      }),
    };
  }

  private refusals(refusals: TypeRefusals): RefusalCells | null {
    if (refusals.kind !== 'shown') {
      return null;
    }
    return {
      count: numberFormat.format(refusals.forecastCount),
      share: formatPercent(refusals.refusedShare),
      // A reason nobody met has a zero share: only the ones that happened are listed.
      reasons: refusals.reasons
        .filter((item) => item.share > 0)
        .map((item) =>
          this.transloco.translate('analytics.data.reasonShare', {
            reason: this.transloco.translate(`analytics.data.reason.${item.reason}`),
            percent: formatPercent(item.share),
          }),
        ),
    };
  }
}
