import type { EChartsCoreOption } from 'echarts/core';
import { EstimationReport, ShownEstimationGroup } from '../../domain/analytics/estimation-report';
import { ShownTrustGroup, TrustReport } from '../../domain/analytics/trust-report';
import { visibleGroups } from '../../domain/analytics/visible';
import { ChartColors } from '../shared/chart-colors';

export interface TrustChartTexts {
  /** Name of the bars, e.g. "Hits in the range". */
  readonly series: string;
  /** Label of the line of the nominal coverage. */
  readonly nominal: string;
  /** A calendar month key (`yyyy-MM`) as text. */
  readonly month: (key: string) => string;
  /** A share (0..1) as text. */
  readonly percent: (share: number) => string;
  /** Tooltip of a bar, as HTML-safe text lines (the component escapes what the API sent). */
  readonly tooltip: (group: ShownTrustGroup) => string;
}

export interface EstimationChartTexts {
  readonly series: string;
  readonly percent: (share: number) => string;
  readonly tooltip: (group: ShownEstimationGroup) => string;
}

/** A group with few samples is drawn paler; the table says why. */
const LOW_DATA_OPACITY = 0.55;

function percentAxis(colors: ChartColors, percent: (share: number) => string) {
  return {
    type: 'value' as const,
    min: 0,
    max: 1,
    axisLabel: { color: colors.onSurfaceVariant, formatter: (value: number) => percent(value) },
    axisLine: { show: true, lineStyle: { color: colors.outline } },
    splitLine: { lineStyle: { color: colors.outlineVariant } },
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
  const groups = visibleGroups(report.groups).filter((group) => group.withinRangeShare !== null);
  const nominal = Number.isFinite(report.nominalCoverage) ? report.nominalCoverage : null;
  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 56, right: 24, top: 32, bottom: 40, containLabel: false },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (params: { data?: { group?: ShownTrustGroup } }) => {
        const group = params.data?.group;
        return group === undefined ? '' : texts.tooltip(group);
      },
    },
    xAxis: {
      type: 'category',
      data: groups.map((group) => texts.month(group.key)),
      axisLabel: { color: colors.onSurfaceVariant },
      axisLine: { lineStyle: { color: colors.outline } },
      axisTick: { show: false },
    },
    yAxis: percentAxis(colors, texts.percent),
    series: [
      {
        type: 'bar',
        name: texts.series,
        barMaxWidth: 48,
        data: groups.map((group) => ({
          value: group.withinRangeShare,
          group,
          itemStyle: {
            color: colors.primary,
            opacity: group.lowData ? LOW_DATA_OPACITY : 1,
          },
        })),
        markLine:
          nominal === null
            ? undefined
            : {
                silent: true,
                symbol: 'none',
                lineStyle: { color: colors.onSurface, type: 'dashed', width: 1.5 },
                label: {
                  show: true,
                  position: 'insideEndTop',
                  color: colors.onSurfaceVariant,
                  formatter: texts.nominal,
                },
                data: [{ yAxis: nominal }],
              },
      },
    ],
  };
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
    grid: { left: 16, right: 24, top: 16, bottom: 32, containLabel: true },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (params: { data?: { group?: ShownEstimationGroup } }) => {
        const group = params.data?.group;
        return group === undefined ? '' : texts.tooltip(group);
      },
    },
    xAxis: percentAxis(colors, texts.percent),
    yAxis: {
      type: 'category',
      inverse: true,
      data: groups.map((group) => group.key),
      axisLabel: { color: colors.onSurfaceVariant },
      axisLine: { lineStyle: { color: colors.outline } },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        name: texts.series,
        barMaxWidth: 28,
        data: groups.map((group) => ({
          value: group.withinFactorShare,
          group,
          itemStyle: {
            color: colors.primary,
            opacity: group.lowData ? LOW_DATA_OPACITY : 1,
          },
        })),
      },
    ],
  };
}
