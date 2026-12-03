// The chart builders are pure functions of a palette: here they get the palette of each theme, read
// from the tokens file itself, and the palette is checked to follow a change of the theme.
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TrustReport } from '../../domain/analytics/trust-report';
import { SprintDistributionPoint } from '../../domain/sprints/sprint-plan';
import { Theme, contrast, parseColor, readTheme } from '../../../testing/theme-tokens';
import {
  buildHistogramOption,
  buildPointsChartOption,
  buildTrustChartOption,
} from '../analytics/chart-options';
import { buildAnalogsChartOptions } from '../forecast/analogs/analogs-chart-options';
import { buildContributionOption, buildFitCurveOption } from '../sprints/sprint-chart-options';
import { CHART_TOKENS, ChartColors, injectChartColors } from './chart-colors';

interface Series {
  readonly itemStyle?: {
    readonly color?: unknown;
    readonly borderColor?: string;
    readonly borderRadius?: number;
  };
  readonly lineStyle?: { readonly color: string };
  readonly backgroundStyle?: { readonly color: string };
  readonly markLine?: {
    readonly lineStyle: { readonly color: string };
    readonly label: { readonly color?: string };
  };
  readonly markArea?: { readonly itemStyle: { readonly color: string } };
  readonly data?: readonly { readonly itemStyle?: { readonly color: string } }[];
}

interface Option {
  readonly textStyle: { readonly color: string };
  readonly tooltip: { readonly backgroundColor: string; readonly textStyle: { color: string } };
  readonly series: readonly Series[];
}

function palette(theme: Theme): ChartColors {
  const tokens = readTheme(theme);
  const value = (name: string): string => {
    const found = tokens.get(name);
    if (found === undefined) {
      throw new Error(`no token "${name}" in the ${theme} theme`);
    }
    return found;
  };
  return Object.fromEntries(
    Object.entries(CHART_TOKENS).map(([key, name]) => [key, value(name)]),
  ) as unknown as ChartColors;
}

const POINTS: readonly SprintDistributionPoint[] = [
  { minutes: 600, probability: 0.2 },
  { minutes: 1200, probability: 0.8 },
];

const TRUST = {
  nominalCoverage: 0.7,
  groups: [{ key: '2026-10', hidden: false, withinRangeShare: 0.6, lowData: false }],
} as unknown as TrustReport;

const text = () => '';

function options(colors: ChartColors) {
  return {
    curve: buildFitCurveOption(POINTS, 900, 'hours', 480, colors, {
      axisX: 'x',
      axisY: 'y',
      capacity: 'capacity',
      axisValue: text,
      percent: text,
      tooltip: text,
    }),
    contribution: buildContributionOption([{ label: '1', name: 'a', share: 0.4 }], colors, {
      axisX: 'x',
      axisY: 'y',
      percent: text,
    }),
    trust: buildTrustChartOption(TRUST, colors, {
      series: 's',
      axisX: 'x',
      axisY: 'y',
      lowData: 'low',
      nominal: 'nominal',
      percent: text,
      month: text,
      tooltip: text,
    }),
    histogram: buildHistogramOption([{ label: 'a', count: 1 }], 1, colors, {
      axisX: 'x',
      axisY: 'y',
      ideal: 'ideal',
      tooltip: text,
    }),
    points: buildPointsChartOption([], { min: 60, max: 600 }, (value) => value, colors, {
      axisX: 'x',
      axisY: 'y',
      axisValue: text,
      tooltip: text,
    }),
    analogs: buildAnalogsChartOptions([], { from: 1, to: 3, likely: 2 }, colors, {
      axisTime: 'x',
      axisValue: 'y',
      range: 'range',
      tooltip: text,
    }),
  } as unknown as Record<string, Option>;
}

describe.each(['light', 'dark'] as const)('charts in the %s theme', (theme) => {
  const colors = palette(theme);
  const built = options(colors);

  it('writes text and tooltips in the colours of the theme', () => {
    for (const option of Object.values(built)) {
      expect(option.textStyle.color).toBe(colors.onSurface);
      expect(option.tooltip.backgroundColor).toBe(colors.surface);
      expect(option.tooltip.textStyle.color).toBe(colors.onSurface);
    }
  });

  it('draws the series in the accent and the capacity in its own colour', () => {
    expect(built['curve'].series[0].lineStyle?.color).toBe(colors.primary);
    expect(built['curve'].series[0].markLine?.lineStyle.color).toBe(colors.capacity);
    expect(built['curve'].series[0].markLine?.label.color).toBe(colors.capacity);
    expect(built['histogram'].series[0].itemStyle?.color).toBe(colors.primary);
    expect(built['trust'].series[0].data?.[0].itemStyle?.color).toBe(colors.primary);
    expect(built['analogs'].series[0].markLine?.lineStyle.color).toBe(colors.primary);
    expect(built['analogs'].series[0].markArea?.itemStyle.color).toBe(colors.band);
    expect(built['points'].series[2].itemStyle?.color).toBe(colors.primary);
  });

  it('draws the contributions as outlined pills on a track', () => {
    const [series] = built['contribution'].series;

    expect(series.backgroundStyle?.color).toBe(colors.track);
    expect(series.itemStyle?.borderColor).toBe(colors.primary);
    expect(series.itemStyle?.borderRadius).toBeGreaterThan(0);
    expect(series.itemStyle?.color).toMatchObject({
      colorStops: [{ color: colors.rangeFrom }, { color: colors.rangeTo }],
    });
  });

  it.each(['primary', 'capacity', 'outline', 'onSurface', 'onSurfaceVariant'] as const)(
    'keeps %s at 3:1 or more against the card',
    (key) => {
      expect(contrast(parseColor(colors[key]), parseColor(colors.surface))).toBeGreaterThanOrEqual(
        3,
      );
    },
  );
});

describe('injectChartColors', () => {
  afterEach(() => document.documentElement.removeAttribute('data-theme'));

  it('reads the palette again when the theme changes, without a reload', async () => {
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          color: document.documentElement.getAttribute('data-theme') ?? 'none',
        }) as CSSStyleDeclaration,
    );
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: document }] });
    document.documentElement.setAttribute('data-theme', 'light');
    const colors = TestBed.runInInjectionContext(() => injectChartColors());
    expect(colors().primary).toBe('light');

    document.documentElement.setAttribute('data-theme', 'dark');
    await Promise.resolve();

    expect(colors().primary).toBe('dark');
    expect(colors().capacity).toBe('dark');
  });
});
