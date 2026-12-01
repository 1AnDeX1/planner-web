import { ChangeDetectionStrategy, Component, InjectionToken, inject, input } from '@angular/core';
import type { EChartsCoreOption } from 'echarts/core';
import { NGX_ECHARTS_CONFIG, NgxEchartsDirective } from 'ngx-echarts';
import { EchartsLoader, startLazyEcharts } from '../shared/lazy-echarts';

export type { EchartsLoader } from '../shared/lazy-echarts';

export const ECHARTS_LOADER = new InjectionToken<EchartsLoader>('ECHARTS_LOADER', {
  providedIn: 'root',
  factory: () => () => import('./echarts-setup'),
});

/**
 * The one place the analytics pages touch ECharts: bars, and the lines and points of the
 * calibration. It only draws the option it is given (built by the pure functions in
 * `chart-options.ts`), follows the width of the page and carries the text alternative as
 * `aria-label`.
 *
 * ECharts is loaded on demand by this component and not by `ngx-echarts` (see `startLazyEcharts`): a
 * placeholder of the final height is shown first, the chart element is created only once the module
 * is here, and nothing is created at all when the component is gone by then.
 */
@Component({
  selector: 'app-bar-chart',
  imports: [NgxEchartsDirective],
  providers: [{ provide: NGX_ECHARTS_CONFIG, useFactory: () => inject(BarChartComponent).config }],
  template: `
    @if (loaded()) {
      <div
        class="chart"
        role="img"
        echarts
        [options]="options()"
        [autoResize]="true"
        [attr.aria-label]="ariaLabel()"
        [style.height.px]="height()"
      ></div>
    } @else {
      <div
        class="chart placeholder"
        role="img"
        [attr.aria-label]="ariaLabel()"
        [style.height.px]="height()"
      ></div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .chart {
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarChartComponent {
  readonly options = input.required<EChartsCoreOption>();
  /** The figure described in words, already translated. */
  readonly ariaLabel = input.required<string>();
  readonly height = input(320);

  private readonly lazy = startLazyEcharts(inject(ECHARTS_LOADER));

  /** What the directive reads when it is created; `echarts` is filled in once the module is here. */
  readonly config = this.lazy.config;

  protected readonly loaded = this.lazy.loaded;
}
