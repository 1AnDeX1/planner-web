import { DOCUMENT, DestroyRef, Signal, inject, signal } from '@angular/core';

/** Colours resolved from the theme (a canvas cannot read CSS variables). */
export interface ChartColors {
  readonly primary: string;
  readonly onSurface: string;
  readonly onSurfaceVariant: string;
  readonly outline: string;
  readonly outlineVariant: string;
  readonly surface: string;
  readonly band: string;
}

export const FALLBACK_CHART_COLORS: ChartColors = {
  primary: '#3f51b5',
  onSurface: '#1b1b1f',
  onSurfaceVariant: '#46464f',
  outline: '#777680',
  outlineVariant: '#c7c5d0',
  surface: '#ffffff',
  band: 'rgba(63, 81, 181, 0.12)',
};

/** A canvas cannot use `var(--x)`, so each token is resolved through a probe element. */
export function readChartColors(document: Document): ChartColors {
  const view = document.defaultView;
  const probe = document.createElement('span');
  probe.style.display = 'none';
  const parent = document.body ?? document.documentElement;
  parent.appendChild(probe);
  try {
    const resolve = (token: string, fallback: string): string => {
      probe.style.color = '';
      probe.style.color = `var(${token})`;
      const value = view?.getComputedStyle(probe).color ?? '';
      return value !== '' ? value : fallback;
    };
    const fallback = FALLBACK_CHART_COLORS;
    return {
      primary: resolve('--mat-sys-primary', fallback.primary),
      onSurface: resolve('--mat-sys-on-surface', fallback.onSurface),
      onSurfaceVariant: resolve('--mat-sys-on-surface-variant', fallback.onSurfaceVariant),
      outline: resolve('--mat-sys-outline', fallback.outline),
      outlineVariant: resolve('--mat-sys-outline-variant', fallback.outlineVariant),
      surface: resolve('--mat-sys-surface', fallback.surface),
      band: resolve('--mat-sys-primary-container', fallback.band),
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
