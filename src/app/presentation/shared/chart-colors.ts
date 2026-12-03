import { DOCUMENT, DestroyRef, Signal, inject, signal } from '@angular/core';

/** The palette of the charts, resolved from the theme (a canvas cannot read CSS variables). */
export interface ChartColors {
  /** The series: bars, points and lines. */
  readonly primary: string;
  readonly onSurface: string;
  readonly onSurfaceVariant: string;
  /** Axes and what is set aside. */
  readonly outline: string;
  /** The grid. */
  readonly outlineVariant: string;
  /** What the figure stands on. */
  readonly surface: string;
  /** A pale fill of the accent: the band of a range, a bar with few samples. */
  readonly band: string;
  /** The line of the capacity of a sprint. */
  readonly capacity: string;
  /** The two ends of the gradient of a pill bar, and the track under it. */
  readonly rangeFrom: string;
  readonly rangeTo: string;
  readonly track: string;
}

/** Where each colour of a chart comes from (`styles/_tokens.scss`, without the `--pl-` prefix). */
export const CHART_TOKENS: Readonly<Record<keyof ChartColors, string>> = {
  primary: 'primary',
  onSurface: 'text',
  onSurfaceVariant: 'text-muted',
  outline: 'text-muted',
  outlineVariant: 'line',
  surface: 'surface-solid',
  band: 'info-bg',
  capacity: 'capacity',
  rangeFrom: 'range-from',
  rangeTo: 'range-to',
  track: 'track',
};

/** Only where there is no style sheet to read (unit tests): plain colour words, no theme. */
// check:tokens-disable (the one exception: jsdom resolves no variable, a browser never shows these)
export const FALLBACK_CHART_COLORS: ChartColors = {
  primary: 'steelblue',
  onSurface: 'black',
  onSurfaceVariant: 'dimgray',
  outline: 'dimgray',
  outlineVariant: 'gainsboro',
  surface: 'white',
  band: 'aliceblue',
  capacity: 'chocolate',
  rangeFrom: 'lightblue',
  rangeTo: 'steelblue',
  track: 'whitesmoke',
};
// check:tokens-enable

/** A canvas cannot use `var(--x)`, so each token is resolved through a probe element. */
export function readChartColors(document: Document): ChartColors {
  const view = document.defaultView;
  const probe = document.createElement('span');
  probe.style.display = 'none';
  const parent = document.body ?? document.documentElement;
  parent.appendChild(probe);
  try {
    const resolve = (key: keyof ChartColors): string => {
      probe.style.color = '';
      probe.style.color = `var(--pl-${CHART_TOKENS[key]})`;
      const value = view?.getComputedStyle(probe).color ?? '';
      return value !== '' ? value : FALLBACK_CHART_COLORS[key];
    };
    return {
      primary: resolve('primary'),
      onSurface: resolve('onSurface'),
      onSurfaceVariant: resolve('onSurfaceVariant'),
      outline: resolve('outline'),
      outlineVariant: resolve('outlineVariant'),
      surface: resolve('surface'),
      band: resolve('band'),
      capacity: resolve('capacity'),
      rangeFrom: resolve('rangeFrom'),
      rangeTo: resolve('rangeTo'),
      track: resolve('track'),
    };
  } finally {
    probe.remove();
  }
}

/**
 * Calls `onChange` when the theme changes: through `data-theme` on <html> or through the system
 * setting. Stops with `destroyRef`. Call from a constructor (injection context).
 */
export function watchChartTheme(
  document: Document,
  destroyRef: DestroyRef,
  onChange: () => void,
): void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  const scheme =
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  scheme?.addEventListener('change', onChange);
  destroyRef.onDestroy(() => {
    observer.disconnect();
    scheme?.removeEventListener('change', onChange);
  });
}

/** The theme colours as a signal that follows theme changes. Call from a constructor or field. */
export function injectChartColors(): Signal<ChartColors> {
  const document = inject(DOCUMENT);
  const colors = signal(readChartColors(document));
  watchChartTheme(document, inject(DestroyRef), () => colors.set(readChartColors(document)));
  return colors.asReadonly();
}
