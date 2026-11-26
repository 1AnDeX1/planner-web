import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { EstimationReport, ShownEstimationGroup } from '../../domain/analytics/estimation-report';
import { formatRatio } from '../../domain/analytics/ratio';
import { visibleGroups } from '../../domain/analytics/visible';
import { formatPercent } from '../../domain/common/percent';
import { injectChartColors } from '../shared/chart-colors';
import { TermTooltipComponent } from '../shared/term-tooltip/term-tooltip.component';
import { BarChartComponent } from './bar-chart.component';
import { buildEstimationChartOption } from './chart-options';

const numberFormat = new Intl.NumberFormat('uk-UA');
const factorFormat = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** The tooltip of ECharts is HTML, so a name that came from the API is escaped first. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

interface EstimationRow {
  readonly key: string;
  readonly hidden: boolean;
  readonly within: string;
  readonly median: string;
  readonly issues: string;
  readonly people: string;
  readonly lowData: boolean;
  readonly underestimated: boolean;
}

/**
 * The team analytics of the estimates: the shown groups as bars and as a table. The API gives the
 * groups and no total, and nothing is added up here. A hidden group is a table row with its name and
 * the words "group too small to show" and nothing else; it is not in the chart. The page explains
 * in words that some groups are hidden (the API gives no count here, so no count is shown).
 */
@Component({
  selector: 'app-estimation-report',
  imports: [BarChartComponent, MatIcon, TermTooltipComponent, TranslocoPipe],
  templateUrl: './estimation-report.component.html',
  styleUrl: './report.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimationReportComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly colors = injectChartColors();

  readonly report = input.required<EstimationReport>();

  protected readonly factorText = computed(() => factorFormat.format(this.report().factor));

  /** There is at least one hidden group: say so (without a number). */
  protected readonly anyHidden = computed(() => this.report().groups.some((group) => group.hidden));

  protected readonly teamUnderestimates = computed(
    () => this.report().systematicUnderestimation === true,
  );
  protected readonly overlaps = computed(() => this.report().groupBy === 'component');

  /** The bars of the chart: the shown groups that have a share (the same rule as the option). */
  private readonly chartGroups = computed(() =>
    visibleGroups(this.report().groups).flatMap((group) =>
      group.withinFactorShare === null ? [] : [{ key: group.key, share: group.withinFactorShare }],
    ),
  );

  protected readonly hasChart = computed(() => this.chartGroups().length > 0);

  /** Room for one row per bar, so long lists stay readable. */
  protected readonly chartHeight = computed(() =>
    Math.max(200, this.chartGroups().length * 40 + 80),
  );

  protected readonly rows = computed<readonly EstimationRow[]>(() =>
    this.report().groups.map((group) => {
      if (group.hidden) {
        return {
          key: group.key,
          hidden: true,
          within: '',
          median: '',
          issues: '',
          people: '',
          lowData: false,
          underestimated: false,
        };
      }
      return {
        key: group.key,
        hidden: false,
        within: group.withinFactorShare === null ? '' : formatPercent(group.withinFactorShare),
        median:
          group.medianActualToEstimate === null ? '' : formatRatio(group.medianActualToEstimate),
        issues: group.issueCount === null ? '' : numberFormat.format(group.issueCount),
        people: group.personCount === null ? '' : numberFormat.format(group.personCount),
        lowData: group.lowData,
        underestimated: group.systematicUnderestimation,
      };
    }),
  );

  protected readonly options = computed(() =>
    buildEstimationChartOption(this.report(), this.colors(), {
      series: this.transloco.translate('analytics.estimation.chart.series'),
      percent: formatPercent,
      tooltip: (group) => this.tooltip(group),
    }),
  );

  /** Lists only what the chart shows (the shown groups), so a hidden one is not mentioned. */
  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('analytics.estimation.chart.ariaLabel', {
      items: this.chartGroups()
        .map((group) =>
          this.transloco.translate('analytics.estimation.chart.ariaItem', {
            label: group.key,
            percent: formatPercent(group.share),
          }),
        )
        .join('; '),
    }),
  );

  private tooltip(group: ShownEstimationGroup): string {
    const lines = [`<strong>${escapeHtml(group.key)}</strong>`];
    if (group.withinFactorShare !== null) {
      lines.push(
        `${this.transloco.translate('analytics.estimation.chart.series')}: ${formatPercent(group.withinFactorShare)}`,
      );
    }
    if (group.issueCount !== null) {
      lines.push(
        `${this.transloco.translate('analytics.estimation.tooltip.issues')}: ${numberFormat.format(group.issueCount)}`,
      );
    }
    if (group.medianActualToEstimate !== null) {
      lines.push(
        `${this.transloco.translate('analytics.estimation.tooltip.median')}: ${formatRatio(group.medianActualToEstimate)}`,
      );
    }
    if (group.lowData) {
      lines.push(this.transloco.translate('analytics.estimation.table.lowData'));
    }
    return lines.join('<br>');
  }
}
