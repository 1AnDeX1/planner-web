import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DurationUnit } from '../../domain/common/duration';
import { formatNumber } from '../../domain/common/number-format';
import { formatAboutPercent, formatPercent } from '../../domain/common/percent';
import { ForecastRange } from '../../domain/forecasts/forecast';
import {
  SprintConfidence,
  SprintResult,
  hasEstimatesForMost,
  recommendedPrefix,
} from '../../domain/sprints/sprint-plan';
import { injectChartColors } from '../shared/chart-colors';
import { DurationText } from '../shared/duration-text';
import { RangeBarComponent } from '../shared/range-bar/range-bar.component';
import { TermTooltipComponent } from '../shared/term-tooltip/term-tooltip.component';
import {
  ContributionBar,
  buildContributionOption,
  buildFitCurveOption,
} from './sprint-chart-options';
import { SprintChartComponent } from './sprint-chart.component';

/** The longest title on the axis of the contributions; a task with a key shows its key. */
const AXIS_LABEL_MAX = 28;

/**
 * What the plan gives, every number as the API returned it: the chance of fitting, the
 * recommendation, the range of the sum against the capacity, the user's estimates, the curve of
 * fitting by capacity and what each task adds to the uncertainty. Each chart has a table.
 */
@Component({
  selector: 'app-sprint-result',
  imports: [RangeBarComponent, SprintChartComponent, TermTooltipComponent, TranslocoPipe],
  templateUrl: './sprint-result.component.html',
  styleUrl: './sprint-result.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SprintResultComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly colors = injectChartColors();

  readonly result = input.required<SprintResult>();
  /** The capacity and the confidence the result was computed for. */
  readonly capacityMinutes = input.required<number>();
  readonly confidence = input.required<SprintConfidence>();
  readonly unit = input.required<DurationUnit>();
  readonly workdayMinutes = input.required<number>();
  /** Title and key by forecast id. */
  readonly names =
    input.required<
      ReadonlyMap<string, { readonly title: string; readonly issueKey: string | null }>
    >();
  /** The text of a task whose title is not known. */
  readonly unnamed = input.required<string>();

  protected readonly fit = computed(() => formatAboutPercent(this.result().pFit));

  protected readonly recommendation = computed(() => {
    const result = this.result();
    const count = result.recommendedCount;
    const total = result.items.length;
    const prefix = recommendedPrefix(result);
    const params = {
      confidence: formatPercent(this.confidence()),
      count,
      total,
      fit: prefix === null ? '' : formatAboutPercent(prefix.pFit),
    };
    const kind = count === 0 || prefix === null ? 'none' : count >= total ? 'all' : 'some';
    return this.transloco.translate(`sprints.result.recommendation.${kind}`, params);
  });

  protected readonly range = computed<ForecastRange>(() => {
    const { p15Minutes, p50Minutes, p85Minutes } = this.result();
    return { p15Minutes, p50Minutes, p85Minutes };
  });

  /** The estimates against the sum, only when most tasks of the sum have one. */
  protected readonly estimates = computed(() => {
    const result = this.result();
    const sum = result.humanEstimateSumMinutes;
    if (sum === null) {
      return null;
    }
    const coverage = { with: result.itemsWithHumanEstimate, total: result.items.length };
    return hasEstimatesForMost(result)
      ? {
          enough: true as const,
          ...coverage,
          sum: this.text(sum),
          p50: this.text(result.p50Minutes),
        }
      : { enough: false as const, ...coverage };
  });

  protected readonly capacityText = computed(() => this.text(this.capacityMinutes()));

  protected readonly curve = computed(() =>
    buildFitCurveOption(
      this.result().distribution,
      this.capacityMinutes(),
      this.unit(),
      this.workdayMinutes(),
      this.colors(),
      {
        axisX: this.transloco.translate('sprints.result.curve.axisX', {
          unit: this.transloco.translate('sprints.result.curve.axis.' + this.axisUnit()),
        }),
        axisY: this.transloco.translate('sprints.result.curve.columns.probability'),
        capacity: this.transloco.translate('sprints.result.curve.capacityMark', {
          percent: this.fit(),
        }),
        axisValue: (value) =>
          `${formatNumber(value)} ${this.transloco.translate('sprints.result.curve.axis.' + this.axisUnit())}`,
        percent: formatPercent,
        tooltip: (minutes, probability) =>
          this.transloco.translate('sprints.result.curve.tooltip', {
            capacity: this.text(minutes),
            percent: formatPercent(probability),
          }),
      },
    ),
  );

  protected readonly curveLabel = computed(() =>
    this.transloco.translate('sprints.result.curve.ariaLabel', {
      capacity: this.capacityText(),
      percent: this.fit(),
    }),
  );

  protected readonly curveRows = computed(() =>
    this.result().distribution.map((point) => ({
      minutes: point.minutes,
      capacity: this.text(point.minutes),
      probability: formatPercent(point.probability),
    })),
  );

  private readonly bars = computed<readonly ContributionBar[]>(() =>
    this.result().items.map((item) => {
      const info = this.names().get(item.forecastId);
      const title = info?.title ?? this.unnamed();
      const short =
        title.length > AXIS_LABEL_MAX ? `${title.slice(0, AXIS_LABEL_MAX - 1)}…` : title;
      return {
        // Positions make the labels of the axis distinct even for equal titles.
        label: `${item.position}. ${info?.issueKey ?? short}`,
        name: info?.issueKey ? `${info.issueKey} ${title}` : title,
        share: item.varianceShare,
      };
    }),
  );

  /** No task varies (every sample is one value): there is nothing to compare. */
  protected readonly noSpread = computed(() => this.bars().every((bar) => bar.share === 0));

  protected readonly contribution = computed(() =>
    buildContributionOption(this.bars(), this.colors(), {
      axisX: this.transloco.translate('sprints.result.contribution.axisX'),
      axisY: this.transloco.translate('sprints.result.contribution.axisY'),
      percent: formatPercent,
    }),
  );
  protected readonly contributionHeight = computed(() => 48 + this.bars().length * 32);
  protected readonly contributionLabel = computed(() =>
    this.transloco.translate('sprints.result.contribution.ariaLabel', {
      count: this.bars().length,
    }),
  );
  protected readonly contributionRows = computed(() =>
    this.bars().map((bar) => ({
      label: bar.label,
      name: bar.name,
      share: formatPercent(bar.share),
    })),
  );

  private axisUnit(): DurationUnit {
    return this.unit() === 'days' && this.workdayMinutes() > 0 ? 'days' : 'hours';
  }

  private text(minutes: number): string {
    return this.durations.format(minutes, this.unit(), this.workdayMinutes());
  }
}
