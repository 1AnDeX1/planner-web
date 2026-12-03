import type { EChartsCoreOption } from 'echarts/core';
import { AxisBounds } from '../../domain/analytics/calibration-chart';
import { ShownTypeAccuracy, TypeAccuracyReport } from '../../domain/analytics/calibration-report';
import { EstimationReport, ShownEstimationGroup } from '../../domain/analytics/estimation-report';
import { ShownTrustGroup, TrustReport } from '../../domain/analytics/trust-report';
import { visibleGroups } from '../../domain/analytics/visible';
import { AccuracyPoint } from '../../domain/feedback/accuracy';
import { axisName, tooltipBox } from '../shared/chart-axis';
import { ChartColors } from '../shared/chart-colors';

/** What the bar charts of shares have in common. */
export interface ShareChartTexts {
  /** Name of the bars, e.g. "Hits in the range". */
  readonly series: string;
  readonly axisX: string;
  readonly axisY: string;
  /** Written under the name of a bar with few samples: the pale colour is not the only sign. */
  readonly lowData: string;
  /** A share (0..1) as text. */
  readonly percent: (share: number) => string;
}

export interface TrustChartTexts extends ShareChartTexts {
  /** Label of the line of the nominal coverage. */
  readonly nominal: string;
  /** A calendar month key (`yyyy-MM`) as text. */
  readonly month: (key: string) => string;
  /** Tooltip of a bar, as HTML-safe text lines (the component escapes what the API sent). */
  readonly tooltip: (group: ShownTrustGroup) => string;
}

export interface TypeChartTexts extends ShareChartTexts {
  readonly nominal: string;
  readonly tooltip: (group: ShownTypeAccuracy) => string;
}

export interface EstimationChartTexts extends ShareChartTexts {
  readonly tooltip: (group: ShownEstimationGroup) => string;
}

export interface HistogramBar {
  readonly label: string;
  readonly count: number;
}

export interface HistogramTexts {
  readonly axisX: string;
  readonly axisY: string;
  /** Label of the line at the ratio 1. */
  readonly ideal: string;
  readonly tooltip: (bar: HistogramBar) => string;
}

export interface PointsChartTexts {
  readonly axisX: string;
  readonly axisY: string;
  readonly axisValue: (value: number) => string;
  readonly tooltip: (point: AccuracyPoint) => string;
}

/** A bar with few samples is pale and has a dashed edge; the legend and the axis say why. */
function barStyle(colors: ChartColors, lowData: boolean) {
  return lowData
    ? { color: colors.band, borderColor: colors.primary, borderWidth: 2, borderType: 'dashed' }
    : { color: colors.primary };
}

function percentAxis(colors: ChartColors, percent: (share: number) => string, name: string) {
  return {
    ...axisName(name, colors),
    type: 'value' as const,
    min: 0,
    max: 1,
    axisLabel: { color: colors.onSurfaceVariant, formatter: (value: number) => percent(value) },
    axisLine: { show: true, lineStyle: { color: colors.outline } },
    splitLine: { lineStyle: { color: colors.outlineVariant } },
  };
}

function categoryAxis(colors: ChartColors, name: string, data: readonly string[]) {
  return {
    ...axisName(name, colors),
    type: 'category' as const,
    data,
    axisLabel: { color: colors.onSurfaceVariant, interval: 0 },
    axisLine: { lineStyle: { color: colors.outline } },
    axisTick: { show: false },
  };
}

/** The room right of the plot where the label of the nominal line is written. */
const NOMINAL_ROOM = 108;

/** The dashed line of the share the range is meant to hold; none when the value is not a number. */
function nominalLine(colors: ChartColors, nominal: number, label: string) {
  return Number.isFinite(nominal)
    ? {
        silent: true,
        symbol: 'none',
        lineStyle: { color: colors.onSurface, type: 'dashed', width: 1.5 },
        label: {
          show: true,
          position: 'end',
          color: colors.onSurfaceVariant,
          // Two lines at a space: ECharts would wrap Cyrillic text inside a word.
          formatter: label.replace(' ', '\n'),
        },
        data: [{ yAxis: nominal }],
      }
    : undefined;
}

function itemTooltip<K extends string, T>(key: K, text: (item: T) => string, colors: ChartColors) {
  return {
    ...tooltipBox(colors),
    trigger: 'item' as const,
    formatter: (params: { data?: Partial<Record<K, T>> }) => {
      const item = params.data?.[key];
      return item === undefined ? '' : text(item as T);
    },
  };
}

interface ShareGroup {
  readonly withinRangeShare: number | null;
  readonly lowData: boolean;
}

/** Vertical bars of shares of hits with the line of the nominal coverage. */
function hitsOption<T extends ShareGroup>(
  groups: readonly T[],
  nominal: number,
  colors: ChartColors,
  texts: ShareChartTexts & { readonly nominal: string },
  label: (group: T) => string,
  tooltip: (group: T) => string,
): EChartsCoreOption {
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 16, right: Number.isFinite(nominal) ? NOMINAL_ROOM : 24, top: 32, bottom: 16 },
    tooltip: itemTooltip('group', tooltip, colors),
    xAxis: categoryAxis(
      colors,
      texts.axisX,
      groups.map((group) => (group.lowData ? `${label(group)}\n(${texts.lowData})` : label(group))),
    ),
    yAxis: percentAxis(colors, texts.percent, texts.axisY),
    series: [
      {
        type: 'bar',
        name: texts.series,
        barMaxWidth: 48,
        data: groups.map((group) => ({
          value: group.withinRangeShare,
          group,
          itemStyle: barStyle(colors, group.lowData),
        })),
        markLine: nominalLine(colors, nominal, texts.nominal),
      },
    ],
  };
}

/**
 * The bars of the trust chart: one per SHOWN month that has a share of hits, with a line at the
 * nominal coverage. A hidden month is not in the chart at all (no bar, not even an empty or a zero
 * one) and a missing share is never drawn as zero. Pure: no DOM, only the report and the theme.
 */
export function buildTrustChartOption(
  report: TrustReport,
  colors: ChartColors,
  texts: TrustChartTexts,
): EChartsCoreOption {
  return hitsOption(
    visibleGroups(report.groups).filter((group) => group.withinRangeShare !== null),
    report.nominalCoverage,
    colors,
    texts,
    (group) => texts.month(group.key),
    texts.tooltip,
  );
}

/** The same bars by issue type: only the shown types that have a share. */
export function buildTypeChartOption(
  report: TypeAccuracyReport,
  colors: ChartColors,
  texts: TypeChartTexts,
): EChartsCoreOption {
  return hitsOption(
    visibleGroups(report.types).filter((group) => group.withinRangeShare !== null),
    report.nominalCoverage,
    colors,
    texts,
    (group) => group.key,
    texts.tooltip,
  );
}

/**
 * Horizontal bars of the share of issues within the factor of the estimate, one per SHOWN group
 * (a type or a component). Hidden groups are not in the chart. Pure, like the trust one.
 */
export function buildEstimationChartOption(
  report: EstimationReport,
  colors: ChartColors,
  texts: EstimationChartTexts,
): EChartsCoreOption {
  const groups = visibleGroups(report.groups).filter((group) => group.withinFactorShare !== null);
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 16, right: 24, top: 16, bottom: 16 },
    tooltip: itemTooltip('group', texts.tooltip, colors),
    xAxis: percentAxis(colors, texts.percent, texts.axisX),
    yAxis: {
      ...categoryAxis(
        colors,
        texts.axisY,
        groups.map((group) => (group.lowData ? `${group.key}\n(${texts.lowData})` : group.key)),
      ),
      inverse: true,
    },
    series: [
      {
        type: 'bar',
        name: texts.series,
        barMaxWidth: 28,
        data: groups.map((group) => ({
          value: group.withinFactorShare,
          group,
          itemStyle: barStyle(colors, group.lowData),
        })),
      },
    ],
  };
}

/**
 * The histogram of actual / P50: one bar per bucket of the API (the buckets are equally wide on a
 * logarithmic scale, so a category axis draws them truly). The line at the ratio 1 sits on a second,
 * hidden value axis counted in buckets, because a category axis has no place between two bars.
 */
export function buildHistogramOption(
  bars: readonly HistogramBar[],
  idealBoundary: number | null,
  colors: ChartColors,
  texts: HistogramTexts,
): EChartsCoreOption {
  const categories = categoryAxis(
    colors,
    texts.axisX,
    bars.map((bar) => bar.label),
  );
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 16, right: 24, top: 32, bottom: 16 },
    tooltip: itemTooltip('bar', texts.tooltip, colors),
    xAxis: [
      { ...categories, axisLabel: { ...categories.axisLabel, rotate: 30 } },
      { type: 'value', min: 0, max: bars.length, show: false },
    ],
    yAxis: {
      ...axisName(texts.axisY, colors),
      type: 'value',
      minInterval: 1,
      axisLabel: { color: colors.onSurfaceVariant },
      axisLine: { show: true, lineStyle: { color: colors.outline } },
      splitLine: { lineStyle: { color: colors.outlineVariant } },
    },
    series: [
      {
        type: 'bar',
        barCategoryGap: '8%',
        itemStyle: { color: colors.primary },
        data: bars.map((bar) => ({ value: bar.count, bar })),
      },
      {
        type: 'line',
        xAxisIndex: 1,
        data: [],
        markLine:
          idealBoundary === null
            ? undefined
            : {
                silent: true,
                symbol: 'none',
                lineStyle: { color: colors.onSurface, type: 'dashed', width: 2 },
                label: {
                  show: true,
                  position: 'end',
                  color: colors.onSurface,
                  formatter: texts.ideal,
                },
                data: [{ xAxis: idealBoundary }],
              },
      },
    ],
  };
}

/**
 * Forecast against fact for the user's own forecasts, both axes logarithmic with one range: a
 * horizontal whisker from P15 to P85 at the height of the fact, a dot at P50, and the diagonal
 * "fact = forecast". A whisker that crosses the diagonal held the fact. `x` turns minutes into the
 * unit of the axes.
 */
export function buildPointsChartOption(
  points: readonly AccuracyPoint[],
  bounds: AxisBounds,
  x: (minutes: number) => number,
  colors: ChartColors,
  texts: PointsChartTexts,
): EChartsCoreOption {
  const axis = (name: string) => ({
    ...axisName(name, colors),
    type: 'log' as const,
    min: x(bounds.min),
    max: x(bounds.max),
    axisLabel: {
      color: colors.onSurfaceVariant,
      formatter: (value: number) => texts.axisValue(value),
      showMinLabel: false,
      showMaxLabel: false,
      hideOverlap: true,
    },
    axisLine: { show: true, lineStyle: { color: colors.outline } },
    splitLine: { lineStyle: { color: colors.outlineVariant } },
  });
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 16, right: 24, top: 16, bottom: 16 },
    tooltip: itemTooltip('point', texts.tooltip, colors),
    xAxis: axis(texts.axisX),
    yAxis: axis(texts.axisY),
    series: [
      {
        type: 'line',
        silent: true,
        showSymbol: false,
        lineStyle: { color: colors.onSurface, type: 'dashed', width: 1.5 },
        data: [
          [x(bounds.min), x(bounds.min)],
          [x(bounds.max), x(bounds.max)],
        ],
      },
      {
        // One broken line of all the whiskers: a gap between two forecasts, a cap at each end.
        type: 'line',
        silent: true,
        connectNulls: false,
        symbol: 'rect',
        symbolSize: [2, 10],
        lineStyle: { color: colors.primary, width: 1.5, opacity: 0.7 },
        itemStyle: { color: colors.primary },
        data: points.flatMap((point) => [
          [x(point.p15Minutes), x(point.actualMinutes)],
          [x(point.p85Minutes), x(point.actualMinutes)],
          [null, null],
        ]),
      },
      {
        type: 'scatter',
        symbolSize: 9,
        itemStyle: { color: colors.primary, borderColor: colors.surface, borderWidth: 1 },
        data: points.map((point) => ({
          value: [x(point.p50Minutes), x(point.actualMinutes)],
          point,
        })),
      },
    ],
  };
}
