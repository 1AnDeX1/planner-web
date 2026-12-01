import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { biasOf, bucketLabel, idealBoundary } from '../../domain/analytics/calibration-chart';
import { CalibrationReport } from '../../domain/analytics/calibration-report';
import { formatRatio } from '../../domain/analytics/ratio';
import { formatPercent } from '../../domain/common/percent';
import { pluralUk } from '../../domain/common/plural-uk';
import { injectChartColors } from '../shared/chart-colors';
import { TermTooltipComponent } from '../shared/term-tooltip/term-tooltip.component';
import { BarChartComponent } from './bar-chart.component';
import { ChartLegendComponent, LegendItem } from './chart-legend.component';
import { buildHistogramOption } from './chart-options';
import { escapeHtml } from './escape-html';

const numberFormat = new Intl.NumberFormat('uk-UA');

/**
 * The calibration of the project: the figures of the API, a sentence on which way the forecasts
 * lean, and the histogram of actual / P50 with the line "1 = ideal", also as a table. Nothing is
 * counted or added up here.
 */
@Component({
  selector: 'app-calibration-report',
  imports: [BarChartComponent, ChartLegendComponent, MatIcon, TermTooltipComponent, TranslocoPipe],
  template: `
    <div class="report">
      @if (excluded(); as note) {
        <p class="note" data-test="calibration-excluded">
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">visibility_off</mat-icon>
          <span>{{ note }}</span>
        </p>
      }

      @if (figures(); as shown) {
        <dl class="tiles">
          @if (shown.count !== null) {
            <div class="tile">
              <dt>{{ 'analytics.calibration.figures.count' | transloco }}</dt>
              <dd>{{ shown.count }}</dd>
            </div>
          }
          @if (shown.hits !== null) {
            <div class="tile">
              <dt>
                <app-term-tooltip term="coverage" [params]="{ percent: shown.nominal }">{{
                  'analytics.calibration.figures.hits' | transloco
                }}</app-term-tooltip>
              </dt>
              <dd>{{ shown.hits }}</dd>
              <dd class="tile-note">
                {{
                  'analytics.calibration.figures.nominal' | transloco: { percent: shown.nominal }
                }}
              </dd>
            </div>
          }
          @if (shown.median !== null) {
            <div class="tile">
              <dt>
                <app-term-tooltip term="actualToP50">{{
                  'analytics.calibration.figures.median' | transloco
                }}</app-term-tooltip>
              </dt>
              <dd>{{ shown.median }}</dd>
            </div>
          }
        </dl>
        @if (shown.bias !== null) {
          <p class="bias" data-test="calibration-bias">{{ shown.bias }}</p>
        }
        @if (shown.lowData) {
          <p class="muted">{{ 'analytics.lowData' | transloco }}</p>
        }
      }

      @if (bars().length > 0) {
        <section>
          <h3 class="chart-title">{{ 'analytics.calibration.histogram.title' | transloco }}</h3>
          <p class="muted">{{ 'analytics.calibration.histogram.note' | transloco }}</p>
          <app-bar-chart [options]="options()" [ariaLabel]="ariaLabel()" />
          <app-chart-legend [items]="legend" />
          <details class="table-toggle">
            <summary>{{ 'analytics.showTable' | transloco }}</summary>
            <div class="scroll">
              <table data-test="histogram-table">
                <caption class="visually-hidden">
                  {{
                    'analytics.calibration.histogram.caption' | transloco
                  }}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{{ 'analytics.calibration.histogram.axisX' | transloco }}</th>
                    <th scope="col">{{ 'analytics.calibration.histogram.axisY' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (bar of bars(); track bar.label) {
                    <tr>
                      <th scope="row">{{ bar.label }}</th>
                      <td>{{ bar.count }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </details>
        </section>
      }
    </div>
  `,
  styleUrl: './report.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationReportComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly colors = injectChartColors();

  readonly report = input.required<CalibrationReport>();

  protected readonly legend: readonly LegendItem[] = [
    { mark: 'solid', label: this.transloco.translate('analytics.calibration.histogram.axisY') },
    { mark: 'line', label: this.transloco.translate('analytics.calibration.histogram.ideal') },
  ];

  protected readonly figures = computed(() => {
    const { figures, nominalCoverage } = this.report();
    if (figures === null) {
      return null;
    }
    const { forecastCount, withinRangeShare, medianActualToP50 } = figures;
    return {
      count: forecastCount === null ? null : numberFormat.format(forecastCount),
      hits: withinRangeShare === null ? null : formatPercent(withinRangeShare),
      nominal: formatPercent(nominalCoverage),
      median: medianActualToP50 === null ? null : formatRatio(medianActualToP50),
      bias:
        medianActualToP50 === null
          ? null
          : this.transloco.translate(`analytics.calibration.bias.${biasOf(medianActualToP50)}`, {
              value: formatRatio(medianActualToP50),
            }),
      lowData: figures.lowData,
    };
  });

  /** "N months are left out": the count is the API's. */
  protected readonly excluded = computed(() => {
    const { excludesHiddenGroups, hiddenMonthCount } = this.report();
    if (!excludesHiddenGroups || hiddenMonthCount <= 0) {
      return null;
    }
    const form = pluralUk(hiddenMonthCount, ['one', 'few', 'many']);
    return this.transloco.translate(`analytics.excludedMonths.${form}`, {
      count: hiddenMonthCount,
    });
  });

  protected readonly bars = computed(() =>
    this.report().buckets.map((bucket) => ({ label: bucketLabel(bucket), count: bucket.count })),
  );

  protected readonly options = computed(() =>
    buildHistogramOption(this.bars(), idealBoundary(this.report().buckets), this.colors(), {
      axisX: this.transloco.translate('analytics.calibration.histogram.axisX'),
      axisY: this.transloco.translate('analytics.calibration.histogram.axisY'),
      ideal: this.transloco.translate('analytics.calibration.histogram.ideal'),
      tooltip: (bar) =>
        escapeHtml(
          this.transloco.translate('analytics.calibration.histogram.item', {
            label: bar.label,
            count: bar.count,
          }),
        ),
    }),
  );

  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('analytics.calibration.histogram.ariaLabel', {
      items: this.bars()
        .map((bar) =>
          this.transloco.translate('analytics.calibration.histogram.item', {
            label: bar.label,
            count: bar.count,
          }),
        )
        .join('; '),
    }),
  );
}
