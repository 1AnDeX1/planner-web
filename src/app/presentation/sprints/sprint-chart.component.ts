import { ChangeDetectionStrategy, Component, InjectionToken, inject, input } from '@angular/core';
import type { EChartsCoreOption } from 'echarts/core';
import { NGX_ECHARTS_CONFIG, NgxEchartsDirective } from 'ngx-echarts';
import { EchartsLoader, startLazyEcharts } from '../shared/lazy-echarts';

/** Loads the ECharts modules of the sprint charts (a separate lazy chunk). */
export const SPRINT_ECHARTS_LOADER = new InjectionToken<EchartsLoader>('SPRINT_ECHARTS_LOADER', {
  providedIn: 'root',
  factory: () => () => import('./echarts-setup'),
});

/**
 * Draws the option it is given (built by the pure functions in `sprint-chart-options.ts`) and
 * carries the text alternative as `aria-label`. ECharts is loaded on demand (see
 * `startLazyEcharts`); a placeholder of the final height stands until then.
 */
@Component({
  selector: 'app-sprint-chart',
  imports: [NgxEchartsDirective],
  providers: [
    { provide: NGX_ECHARTS_CONFIG, useFactory: () => inject(SprintChartComponent).config },
  ],
  template: `
    @if (loaded()) {
      <div
        class="chart"
        role="img"
        echarts
        [options]="options()"
        [attr.aria-label]="ariaLabel()"
        [autoResize]="true"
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
export class SprintChartComponent {
  readonly options = input.required<EChartsCoreOption>();
  /** The figure described in words, already translated. */
  readonly ariaLabel = input.required<string>();
  readonly height = input(300);

  private readonly lazy = startLazyEcharts(inject(SPRINT_ECHARTS_LOADER));

  /** What the directive reads when it is created; `echarts` is filled in once the module is here. */
  readonly config = this.lazy.config;

  protected readonly loaded = this.lazy.loaded;
}
