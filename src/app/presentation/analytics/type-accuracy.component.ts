import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ShownTypeAccuracy, TypeAccuracyReport } from '../../domain/analytics/calibration-report';
import { formatRatio } from '../../domain/analytics/ratio';
import { visibleGroups } from '../../domain/analytics/visible';
import { formatPercent } from '../../domain/common/percent';
import { pluralUk } from '../../domain/common/plural-uk';
import { injectChartColors } from '../shared/chart-colors';
import { BarChartComponent } from './bar-chart.component';
import { ChartLegendComponent, LegendItem } from './chart-legend.component';
import { buildTypeChartOption } from './chart-options';
import { escapeHtml } from './escape-html';

const numberFormat = new Intl.NumberFormat('uk-UA');

/**
 * The hits of the range by issue type: bars of the shown types with the expected share, and a table
 * of all of them. A hidden type is a row with its name and the words that it is hidden, nothing
 * else.
 */
@Component({
  selector: 'app-type-accuracy',
  imports: [BarChartComponent, ChartLegendComponent, MatIcon, TranslocoPipe],
  template: `
    <div class="report">
      <div class="notes">
        @if (anyHidden()) {
          <p class="note" data-test="types-hidden">
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true"
              >visibility_off</mat-icon
            >
            <span>{{ 'analytics.byType.someHidden' | transloco }}</span>
          </p>
        }
        @if (excluded(); as note) {
          <p class="note">
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">info</mat-icon>
            <span>{{ note }}</span>
          </p>
        }
      </div>

      @if (hasChart()) {
        <div>
          <app-bar-chart [options]="options()" [ariaLabel]="ariaLabel()" />
          <app-chart-legend [items]="legend()" />
        </div>
      } @else {
        <p class="muted">{{ 'analytics.byType.noChart' | transloco }}</p>
      }

      <details class="table-toggle">
        <summary>{{ 'analytics.showTable' | transloco }}</summary>
        <div class="scroll">
          <table data-test="type-table">
            <caption class="visually-hidden">
              {{
                'analytics.byType.title' | transloco
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ 'analytics.byType.table.type' | transloco }}</th>
                <th scope="col">{{ 'analytics.byType.table.hits' | transloco }}</th>
                <th scope="col">{{ 'analytics.byType.table.count' | transloco }}</th>
                <th scope="col">{{ 'analytics.byType.table.median' | transloco }}</th>
                <th scope="col">{{ 'analytics.byType.table.note' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.key) {
                <tr [attr.data-hidden]="row.hidden ? 'true' : null">
                  <th scope="row">{{ row.key }}</th>
                  @if (row.hidden) {
                    <td class="hidden-cell" colspan="4">
                      {{ 'analytics.hidden.label' | transloco }}
                    </td>
                  } @else {
                    <td>{{ row.hits }}</td>
                    <td>{{ row.count }}</td>
                    <td>{{ row.median }}</td>
                    <td>{{ row.lowData ? ('analytics.lowDataShort' | transloco) : '' }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </details>
    </div>
  `,
  styleUrl: './report.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TypeAccuracyComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly colors = injectChartColors();

  readonly report = input.required<TypeAccuracyReport>();

  private readonly nominalText = computed(() => formatPercent(this.report().nominalCoverage));

  protected readonly anyHidden = computed(() => this.report().types.some((type) => type.hidden));

  protected readonly excluded = computed(() => {
    const { excludesHiddenMonths, hiddenMonthCount } = this.report();
    if (!excludesHiddenMonths || hiddenMonthCount <= 0) {
      return null;
    }
    const form = pluralUk(hiddenMonthCount, ['one', 'few', 'many']);
    return this.transloco.translate(`analytics.excludedMonths.${form}`, {
      count: hiddenMonthCount,
    });
  });

  private readonly chartTypes = computed(() =>
    visibleGroups(this.report().types).flatMap((type) =>
      type.withinRangeShare === null
        ? []
        : [{ key: type.key, share: type.withinRangeShare, lowData: type.lowData }],
    ),
  );

  protected readonly hasChart = computed(() => this.chartTypes().length > 0);

  protected readonly legend = computed<readonly LegendItem[]>(() => {
    const items: LegendItem[] = [
      { mark: 'solid', label: this.transloco.translate('analytics.byType.series') },
    ];
    if (this.chartTypes().some((type) => type.lowData)) {
      items.push({ mark: 'lowData', label: this.transloco.translate('analytics.lowData') });
    }
    items.push({
      mark: 'line',
      label: this.transloco.translate('analytics.nominal', { percent: this.nominalText() }),
    });
    return items;
  });

  protected readonly rows = computed(() =>
    this.report().types.map((type) =>
      type.hidden
        ? { key: type.key, hidden: true, hits: '', count: '', median: '', lowData: false }
        : {
            key: type.key,
            hidden: false,
            hits: type.withinRangeShare === null ? '' : formatPercent(type.withinRangeShare),
            count: type.forecastCount === null ? '' : numberFormat.format(type.forecastCount),
            median: type.medianActualToP50 === null ? '' : formatRatio(type.medianActualToP50),
            lowData: type.lowData,
          },
    ),
  );

  protected readonly options = computed(() =>
    buildTypeChartOption(this.report(), this.colors(), {
      series: this.transloco.translate('analytics.byType.series'),
      axisX: this.transloco.translate('analytics.byType.table.type'),
      axisY: this.transloco.translate('analytics.byType.series'),
      lowData: this.transloco.translate('analytics.lowDataAxis'),
      nominal: this.transloco.translate('analytics.nominal', { percent: this.nominalText() }),
      percent: formatPercent,
      tooltip: (type) => this.tooltip(type),
    }),
  );

  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('analytics.byType.ariaLabel', {
      items: this.chartTypes()
        .map((type) =>
          this.transloco.translate('analytics.byType.ariaItem', {
            label: type.key,
            percent: formatPercent(type.share),
          }),
        )
        .join('; '),
      nominal: this.nominalText(),
    }),
  );

  private tooltip(type: ShownTypeAccuracy): string {
    const lines = [`<strong>${escapeHtml(type.key)}</strong>`];
    if (type.withinRangeShare !== null) {
      lines.push(
        `${this.transloco.translate('analytics.byType.series')}: ${formatPercent(type.withinRangeShare)}`,
      );
    }
    if (type.forecastCount !== null) {
      lines.push(
        `${this.transloco.translate('analytics.byType.table.count')}: ${numberFormat.format(type.forecastCount)}`,
      );
    }
    if (type.lowData) {
      lines.push(this.transloco.translate('analytics.lowDataShort'));
    }
    return lines.join('<br>');
  }
}
