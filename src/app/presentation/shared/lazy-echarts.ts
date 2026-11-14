import { DestroyRef, Signal, inject, signal } from '@angular/core';
import type { NgxEchartsConfig } from 'ngx-echarts';

/** Loads the ECharts modules a chart needs (a separate lazy chunk). */
export type EchartsLoader = () => Promise<unknown>;

export interface LazyEcharts {
  /**
   * What the `echarts` directive reads when it is created. The directive is created only after
   * `loaded()` turned true, so `echarts` is filled in by then.
   */
  readonly config: NgxEchartsConfig;
  /** True once the ECharts module is here and the chart element may be created. */
  readonly loaded: Signal<boolean>;
}

/**
 * Loads ECharts on demand for one chart component (call it in the constructor: it needs the
 * injection context).
 *
 * The `ngx-echarts` directive, given a lazy `import()`, creates the chart when the import ends even
 * if its view was destroyed meanwhile (the user left the page right after it was shown). ECharts
 * then warns that the element has no size, the directive emits `chartInit` after its destruction
 * (NG0953) and the chart instance leaks. So the component loads the module itself, shows a
 * placeholder of the final height until then, creates the chart element only once the module is
 * here and creates nothing when the component is gone by then. A chunk that cannot be loaded leaves
 * the placeholder (with its text alternative) in place.
 */
export function startLazyEcharts(load: EchartsLoader): LazyEcharts {
  const config: NgxEchartsConfig = { echarts: undefined };
  const loaded = signal(false);
  let destroyed = false;
  inject(DestroyRef).onDestroy(() => (destroyed = true));
  void load().then(
    (module) => {
      if (!destroyed) {
        config.echarts = module;
        loaded.set(true);
      }
    },
    () => {
      // The chunk could not be loaded: the placeholder stays; the table next to the chart has the
      // same data.
    },
  );
  return { config, loaded: loaded.asReadonly() };
}
