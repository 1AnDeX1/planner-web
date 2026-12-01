import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { formatRatio } from '../../domain/analytics/ratio';
import { formatMonthKey } from '../../domain/analytics/month-label';
import { ShownTrustGroup, TrustReport } from '../../domain/analytics/trust-report';
import { visibleGroups } from '../../domain/analytics/visible';
import { formatPercent } from '../../domain/common/percent';
import { pluralUk } from '../../domain/common/plural-uk';
import { injectChartColors } from '../shared/chart-colors';
import { TermTooltipComponent } from '../shared/term-tooltip/term-tooltip.component';
import { BarChartComponent } from './bar-chart.component';
import { ChartLegendComponent, LegendItem } from './chart-legend.component';
import { buildTrustChartOption } from './chart-options';

const numberFormat = new Intl.NumberFormat('uk-UA');

interface TrustRow {
  readonly key: string;
  readonly label: string;
  readonly hidden: boolean;
  readonly hits: string;
  readonly count: string;
  readonly authors: string;
  readonly median: string;
  readonly lowData: boolean;
}

/**
 * The report of "can it be trusted": the overall figure, the shown months as bars, and the same
 * months as a table. A hidden month is a table row with its name and the words that it is hidden
 * and nothing else: no number reaches the template, the chart option, the `aria-label` or
 * a tooltip. The flags of the API (`hiddenGroupCount`, `overallExcludesHiddenGroups`) are always
 * explained in words. Nothing is computed from the data.
 */
@Component({
  selector: 'app-trust-report',
  imports: [BarChartComponent, ChartLegendComponent, MatIcon, TermTooltipComponent, TranslocoPipe],
  templateUrl: './trust-report.component.html',
  styleUrl: './report.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrustReportComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly colors = injectChartColors();

  readonly report = input.required<TrustReport>();

  protected readonly nominalText = computed(() => formatPercent(this.report().nominalCoverage));

  /** The overall tile, or `null` when the API gave no share for it (then the tile has no number). */
  protected readonly overall = computed(() => {
    const report = this.report();
    const overall = report.overall;
    if (overall === null || overall.withinRangeShare === null) {
      return null;
    }
    return {
      hits: formatPercent(overall.withinRangeShare),
      count: overall.forecastCount === null ? null : numberFormat.format(overall.forecastCount),
      median: overall.medianActualToP50 === null ? null : formatRatio(overall.medianActualToP50),
      lowData: overall.lowData,
    };
  });

  /**
   * The backtest on the latest completed issues: how many were forecast and refused, as the API
   * counts them, and the share of hits when it had enough data for one.
   */
  protected readonly backtest = computed(() => {
    const coverage = this.report().historicalCoverage;
    return {
      share:
        coverage.status !== 'ok' || coverage.coverage === null
          ? null
          : formatPercent(coverage.coverage),
      nominal: formatPercent(coverage.nominal),
      count: numberFormat.format(coverage.evaluated),
      refused: numberFormat.format(coverage.refused),
    };
  });

  protected readonly legend = computed<readonly LegendItem[]>(() => {
    const items: LegendItem[] = [
      { mark: 'solid', label: this.transloco.translate('analytics.trust.chart.series') },
    ];
    if (visibleGroups(this.report().groups).some((group) => group.lowData)) {
      items.push({ mark: 'lowData', label: this.transloco.translate('analytics.lowData') });
    }
    items.push({
      mark: 'line',
      label: this.transloco.translate('analytics.nominal', { percent: this.nominalText() }),
    });
    return items;
  });

  /** "N groups are hidden": the count is the API's `hiddenGroupCount`, never a count of rows. */
  protected readonly hiddenNote = computed(() => {
    const count = this.report().hiddenGroupCount;
    if (count <= 0) {
      return null;
    }
    const form = pluralUk(count, ['one', 'few', 'many']);
    return this.transloco.translate(`analytics.trust.hiddenMonths.${form}`, { count });
  });

  /** The bars of the chart: the shown months that have a share (the same rule as the option). */
  private readonly chartGroups = computed(() =>
    visibleGroups(this.report().groups).flatMap((group) =>
      group.withinRangeShare === null ? [] : [{ key: group.key, share: group.withinRangeShare }],
    ),
  );

  protected readonly hasChart = computed(() => this.chartGroups().length > 0);

  protected readonly rows = computed<readonly TrustRow[]>(() =>
    this.report().groups.map((group) => {
      const label = formatMonthKey(group.key);
      if (group.hidden) {
        return {
          key: group.key,
          label,
          hidden: true,
          hits: '',
          count: '',
          authors: '',
          median: '',
          lowData: false,
        };
      }
      return {
        key: group.key,
        label,
        hidden: false,
        hits: group.withinRangeShare === null ? '' : formatPercent(group.withinRangeShare),
        count: group.forecastCount === null ? '' : numberFormat.format(group.forecastCount),
        authors: group.authorCount === null ? '' : numberFormat.format(group.authorCount),
        median: group.medianActualToP50 === null ? '' : formatRatio(group.medianActualToP50),
        lowData: group.lowData,
      };
    }),
  );

  protected readonly options = computed(() =>
    buildTrustChartOption(this.report(), this.colors(), {
      series: this.transloco.translate('analytics.trust.chart.series'),
      axisX: this.transloco.translate('analytics.trust.table.month'),
      axisY: this.transloco.translate('analytics.trust.chart.series'),
      lowData: this.transloco.translate('analytics.lowDataAxis'),
      nominal: this.transloco.translate('analytics.nominal', {
        percent: this.nominalText(),
      }),
      month: formatMonthKey,
      percent: formatPercent,
      tooltip: (group) => this.tooltip(group),
    }),
  );

  /** Lists only what the chart shows (the shown months), so a hidden one is not mentioned. */
  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('analytics.trust.chart.ariaLabel', {
      items: this.chartGroups()
        .map((group) =>
          this.transloco.translate('analytics.trust.chart.ariaItem', {
            label: formatMonthKey(group.key),
            percent: formatPercent(group.share),
          }),
        )
        .join('; '),
      nominal: this.nominalText(),
    }),
  );

  private tooltip(group: ShownTrustGroup): string {
    const lines = [`<strong>${formatMonthKey(group.key)}</strong>`];
    if (group.withinRangeShare !== null) {
      lines.push(
        `${this.transloco.translate('analytics.trust.chart.series')}: ${formatPercent(group.withinRangeShare)}`,
      );
    }
    if (group.forecastCount !== null) {
      lines.push(
        `${this.transloco.translate('analytics.trust.tooltip.count')}: ${numberFormat.format(group.forecastCount)}`,
      );
    }
    if (group.lowData) {
      lines.push(this.transloco.translate('analytics.lowDataShort'));
    }
    return lines.join('<br>');
  }
}
