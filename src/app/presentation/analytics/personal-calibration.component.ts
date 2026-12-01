import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { logBounds } from '../../domain/analytics/calibration-chart';
import { DurationUnit } from '../../domain/common/duration';
import { AccuracyPoint } from '../../domain/feedback/accuracy';
import { injectChartColors } from '../shared/chart-colors';
import { DurationText } from '../shared/duration-text';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { BarChartComponent } from './bar-chart.component';
import { ChartLegendComponent, LegendItem } from './chart-legend.component';
import { buildPointsChartOption } from './chart-options';
import { escapeHtml } from './escape-html';

const axisFormat = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 });

/**
 * The user's own forecasts against their facts (the points of the accuracy profile, the caller's
 * only). The API gives none while there are too few of them: then there is an explanation and no
 * chart. Only unit conversion happens here; whether a fact was inside its range is read from the
 * picture, not worked out.
 */
@Component({
  selector: 'app-personal-calibration',
  imports: [BarChartComponent, ChartLegendComponent, EmptyStateComponent, TranslocoPipe],
  template: `
    @if (bounds()) {
      <div class="report">
        <div>
          <p class="muted">{{ 'analytics.personal.note' | transloco }}</p>
          <app-bar-chart [options]="options()" [ariaLabel]="ariaLabel()" [height]="420" />
          <app-chart-legend [items]="legend" />
        </div>
        <details class="table-toggle">
          <summary>{{ 'analytics.showTable' | transloco }}</summary>
          <div class="scroll">
            <table data-test="points-table">
              <caption class="visually-hidden">
                {{
                  'analytics.personal.title' | transloco
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ 'analytics.personal.table.p15' | transloco }}</th>
                  <th scope="col">{{ 'analytics.personal.table.p50' | transloco }}</th>
                  <th scope="col">{{ 'analytics.personal.table.p85' | transloco }}</th>
                  <th scope="col">{{ 'analytics.personal.table.actual' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track $index) {
                  <tr>
                    <td>{{ row.p15 }}</td>
                    <td>{{ row.p50 }}</td>
                    <td>{{ row.p85 }}</td>
                    <td>{{ row.actual }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </details>
      </div>
    } @else {
      <app-empty-state icon="scatter_plot" [message]="'analytics.personal.empty' | transloco" />
    }
  `,
  styleUrl: './report.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalCalibrationComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly colors = injectChartColors();

  readonly points = input.required<readonly AccuracyPoint[]>();
  readonly unit = input.required<DurationUnit>();
  readonly workdayMinutes = input.required<number>();

  protected readonly legend: readonly LegendItem[] = [
    { mark: 'dot', label: this.transloco.translate('analytics.personal.legend.p50') },
    { mark: 'whisker', label: this.transloco.translate('analytics.personal.legend.range') },
    { mark: 'line', label: this.transloco.translate('analytics.personal.legend.diagonal') },
  ];

  protected readonly bounds = computed(() => logBounds(this.points()));

  protected readonly rows = computed(() =>
    this.points().map((point) => ({
      p15: this.text(point.p15Minutes),
      p50: this.text(point.p50Minutes),
      p85: this.text(point.p85Minutes),
      actual: this.text(point.actualMinutes),
    })),
  );

  protected readonly options = computed(() => {
    const bounds = this.bounds() ?? { min: 1, max: 10 };
    const inDays = this.unit() === 'days' && this.workdayMinutes() > 0;
    const divisor = inDays ? this.workdayMinutes() : 60;
    const unit = this.transloco.translate(inDays ? 'units.toggle.days' : 'units.hour');
    return buildPointsChartOption(
      this.points(),
      bounds,
      (minutes) => minutes / divisor,
      this.colors(),
      {
        axisX: this.transloco.translate('analytics.personal.axisX', { unit }),
        axisY: this.transloco.translate('analytics.personal.axisY', { unit }),
        axisValue: (value) => axisFormat.format(value),
        tooltip: (point) =>
          (['p15', 'p50', 'p85', 'actual'] as const)
            .map((key) =>
              escapeHtml(
                `${this.transloco.translate(`analytics.personal.table.${key}`)}: ${this.text(
                  point[`${key}Minutes`],
                )}`,
              ),
            )
            .join('<br>'),
      },
    );
  });

  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('analytics.personal.ariaLabel', { count: this.points().length }),
  );

  private text(minutes: number): string {
    return this.durations.format(minutes, this.unit(), this.workdayMinutes());
  }
}
