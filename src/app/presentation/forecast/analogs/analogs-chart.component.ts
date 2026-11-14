import {
  ChangeDetectionStrategy,
  DestroyRef,
  DOCUMENT,
  Component,
  InjectionToken,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NGX_ECHARTS_CONFIG, NgxEchartsDirective } from 'ngx-echarts';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { formatPercent } from '../../../domain/common/percent';
import { buildChartPoints, chartValue } from '../../../domain/forecasts/analog-chart';
import { Analog, ForecastRange } from '../../../domain/forecasts/forecast';
import { DurationText } from '../../shared/duration-text';
import { ChartColors, readChartColors, watchChartTheme } from '../../shared/chart-colors';
import { EchartsLoader, startLazyEcharts } from '../../shared/lazy-echarts';
import { buildAnalogsChartOptions } from './analogs-chart-options';

/** Loads the ECharts modules of the analogs chart (a separate lazy chunk; tests replace it). */
export const ANALOGS_ECHARTS_LOADER = new InjectionToken<EchartsLoader>('ANALOGS_ECHARTS_LOADER', {
  providedIn: 'root',
  factory: () => () => import('./echarts-setup'),
});

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** The tooltip of ECharts is HTML, so text from the API is escaped first. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/**
 * The analogs as a scatter chart (ECharts, loaded on demand). A table with the same data is always
 * offered ("Show as a table") and the figure has a text description, so the chart is not the only
 * way to read it. Colours come from the theme and are read again when the theme changes.
 *
 * ECharts is loaded by this component and not by `ngx-echarts` (see `startLazyEcharts`): the chart
 * element is created only once the module is here, and nothing is created when the user has left
 * the page (or the forecast changed) before that.
 */
@Component({
  selector: 'app-analogs-chart',
  imports: [NgxEchartsDirective, TranslocoPipe],
  providers: [
    { provide: NGX_ECHARTS_CONFIG, useFactory: () => inject(AnalogsChartComponent).config },
  ],
  templateUrl: './analogs-chart.component.html',
  styleUrl: './analogs-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalogsChartComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly document = inject(DOCUMENT);
  private readonly lazy = startLazyEcharts(inject(ANALOGS_ECHARTS_LOADER));

  /** What the directive reads when it is created; `echarts` is filled in once the module is here. */
  readonly config = this.lazy.config;

  protected readonly loaded = this.lazy.loaded;

  readonly analogs = input.required<readonly Analog[]>();
  readonly range = input<ForecastRange | null>(null);
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number>(480);

  private readonly colors = signal<ChartColors>(this.readColors());

  protected readonly points = computed(() =>
    buildChartPoints(this.analogs(), this.unit(), this.workdayMinutes()),
  );

  protected readonly rows = computed(() =>
    this.analogs().map((analog) => ({
      analog,
      similarity: formatPercent(analog.similarity),
      activeTime: this.durations.format(analog.activeMinutes, this.unit(), this.workdayMinutes()),
      completed: formatDate(analog.completedAt),
      state: this.transloco.translate(
        analog.excluded ? 'analogs.chart.excluded' : 'analogs.chart.used',
      ),
    })),
  );

  protected readonly rangeText = computed(() => {
    const range = this.range();
    return range === null
      ? null
      : {
          from: this.durations.format(range.p15Minutes, this.unit(), this.workdayMinutes()),
          to: this.durations.format(range.p85Minutes, this.unit(), this.workdayMinutes()),
        };
  });

  protected readonly ariaLabel = computed(() => {
    const range = this.rangeText();
    const count = this.analogs().length;
    return range === null
      ? this.transloco.translate('analogs.chart.ariaLabelNoRange', { count })
      : this.transloco.translate('analogs.chart.ariaLabel', { count, ...range });
  });

  protected readonly options = computed(() => {
    const range = this.range();
    const unit = this.unit();
    const workday = this.workdayMinutes();
    const axisValue = this.transloco.translate(
      unit === 'days' ? 'units.toggle.days' : 'units.hour',
    );
    return buildAnalogsChartOptions(
      this.points(),
      range === null
        ? null
        : {
            from: chartValue(range.p15Minutes, unit, workday),
            to: chartValue(range.p85Minutes, unit, workday),
            likely: chartValue(range.p50Minutes, unit, workday),
          },
      this.colors(),
      {
        axisTime: this.transloco.translate('analogs.chart.axisTime'),
        axisValue,
        range: this.transloco.translate('analogs.chart.range'),
        tooltip: (point) =>
          [
            `<strong>${escapeHtml(point.key)}</strong>`,
            `${escapeHtml(this.transloco.translate('analogs.chart.similarity'))}: ${formatPercent(point.similarity)}`,
            `${escapeHtml(this.transloco.translate('analogs.chart.activeTime'))}: ${escapeHtml(
              this.durations.format(point.activeMinutes, unit, workday),
            )}`,
          ].join('<br>'),
      },
    );
  });

  constructor() {
    watchChartTheme(this.document, inject(DestroyRef), () => this.colors.set(this.readColors()));
  }

  private readColors(): ChartColors {
    return readChartColors(this.document);
  }
}
