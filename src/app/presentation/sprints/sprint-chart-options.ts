import type { EChartsCoreOption } from 'echarts/core';
import { DurationUnit } from '../../domain/common/duration';
import { capacityAxis, toAxisValue } from '../../domain/sprints/sprint-chart';
import { SprintDistributionPoint } from '../../domain/sprints/sprint-plan';
import { axisName, tooltipBox } from '../shared/chart-axis';
import { ChartColors } from '../shared/chart-colors';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** The tooltip of ECharts is HTML, so texts that come from the user or the API are escaped. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

export interface FitCurveTexts {
  readonly axisX: string;
  readonly axisY: string;
  /** Label of the line of the current capacity. */
  readonly capacity: string;
  /** A value of the horizontal axis (hours or working days) as text. */
  readonly axisValue: (value: number) => string;
  readonly percent: (share: number) => string;
  /** Tooltip of a point. */
  readonly tooltip: (minutes: number, probability: number) => string;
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

/**
 * "The chance of fitting by capacity": the points of the distribution of the sum as the API gave
 * them, as steps (the share of outcomes within each time), and a line at the current capacity. No
 * point is added or worked out. Pure.
 */
export function buildFitCurveOption(
  points: readonly SprintDistributionPoint[],
  capacityMinutes: number,
  unit: DurationUnit,
  workdayMinutes: number,
  colors: ChartColors,
  texts: FitCurveTexts,
): EChartsCoreOption {
  const x = (minutes: number): number => toAxisValue(minutes, unit, workdayMinutes);
  const bounds = capacityAxis(points, capacityMinutes);
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    // The label of the capacity line sits above the plot and may stick out to the sides.
    grid: { left: 16, right: 80, top: 32, bottom: 32 },
    tooltip: {
      ...tooltipBox(colors),
      trigger: 'axis',
      formatter: (params: readonly { data?: { point?: SprintDistributionPoint } }[]) => {
        const point = params[0]?.data?.point;
        return point === undefined
          ? ''
          : escapeHtml(texts.tooltip(point.minutes, point.probability));
      },
    },
    xAxis: {
      ...axisName(texts.axisX, colors),
      type: 'value',
      min: bounds === null ? undefined : x(bounds.min),
      max: bounds === null ? undefined : x(bounds.max),
      axisLabel: {
        color: colors.onSurfaceVariant,
        formatter: (value: number) => texts.axisValue(value),
        showMinLabel: false,
        showMaxLabel: false,
        hideOverlap: true,
      },
      axisLine: { lineStyle: { color: colors.outline } },
      splitLine: { show: false },
    },
    yAxis: percentAxis(colors, texts.percent, texts.axisY),
    series: [
      {
        type: 'line',
        step: 'end',
        showSymbol: false,
        lineStyle: { color: colors.primary, width: 2 },
        itemStyle: { color: colors.primary },
        data: points.map((point) => ({
          value: [x(point.minutes), point.probability],
          point,
        })),
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: colors.capacity, type: 'solid', width: 2 },
          label: {
            show: true,
            position: 'end',
            color: colors.capacity,
            fontWeight: 'bold',
            formatter: texts.capacity,
          },
          data: [{ xAxis: x(capacityMinutes) }],
        },
      },
    ],
  };
}

export interface ContributionBar {
  /** Short name of the task for the axis. */
  readonly label: string;
  /** The full name, for the tooltip. */
  readonly name: string;
  /** 0..1, as the API gave it. */
  readonly share: number;
}

export interface ContributionTexts {
  readonly axisX: string;
  readonly axisY: string;
  readonly percent: (share: number) => string;
}

/** Larger than any bar is high, so the ends are round: a pill. */
const PILL = 999;

/** The gradient of a range, left to right. */
function rangeGradient(colors: ChartColors) {
  return {
    type: 'linear' as const,
    x: 0,
    y: 0,
    x2: 1,
    y2: 0,
    colorStops: [
      { offset: 0, color: colors.rangeFrom },
      { offset: 1, color: colors.rangeTo },
    ],
  };
}

/**
 * Horizontal bars of the share of the uncertainty each task brings, in the order of priority: pills
 * on a track, each outlined so that its pale end is not lost.
 */
export function buildContributionOption(
  bars: readonly ContributionBar[],
  colors: ChartColors,
  texts: ContributionTexts,
): EChartsCoreOption {
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 16, right: 56, top: 8, bottom: 24 },
    tooltip: {
      ...tooltipBox(colors),
      trigger: 'item',
      formatter: (params: { data?: { bar?: ContributionBar } }) => {
        const bar = params.data?.bar;
        return bar === undefined
          ? ''
          : `${escapeHtml(bar.name)}<br />${escapeHtml(texts.percent(bar.share))}`;
      },
    },
    xAxis: {
      ...axisName(texts.axisX, colors),
      type: 'value',
      min: 0,
      axisLabel: {
        color: colors.onSurfaceVariant,
        formatter: (value: number) => texts.percent(value),
        hideOverlap: true,
      },
      splitLine: { show: false },
    },
    yAxis: {
      ...axisName(texts.axisY, colors),
      type: 'category',
      inverse: true,
      data: bars.map((bar) => bar.label),
      axisLabel: { color: colors.onSurfaceVariant },
      axisLine: { lineStyle: { color: colors.outline } },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 18,
        showBackground: true,
        backgroundStyle: { color: colors.track, borderRadius: PILL },
        itemStyle: {
          color: rangeGradient(colors),
          borderColor: colors.primary,
          borderWidth: 1.5,
          borderRadius: PILL,
        },
        label: {
          show: true,
          position: 'right',
          color: colors.onSurface,
          formatter: (params: { data?: { bar?: ContributionBar } }) =>
            params.data?.bar === undefined ? '' : texts.percent(params.data.bar.share),
        },
        data: bars.map((bar) => ({ value: bar.share, bar })),
      },
    ],
  };
}
