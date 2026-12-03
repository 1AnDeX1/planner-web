import type { EChartsCoreOption } from 'echarts/core';
import { formatMonth } from '../../../domain/common/month-format';
import { ChartPoint } from '../../../domain/forecasts/analog-chart';
import { axisName, tooltipBox } from '../../shared/chart-axis';
import type { ChartColors } from '../../shared/chart-colors';

export type { ChartColors };

export interface ChartTexts {
  readonly axisTime: string;
  readonly axisValue: string;
  readonly range: string;
  /** Tooltip of a point, given as text lines (the key, the similarity, the time). */
  readonly tooltip: (point: ChartPoint) => string;
}

export interface ChartBand {
  readonly from: number;
  readonly to: number;
  readonly likely: number;
}

const MIN_SYMBOL = 10;
const MAX_SYMBOL = 30;

/** The size of a point follows its similarity (0..1): layout only. */
function symbolSize(similarity: number): number {
  return MIN_SYMBOL + (MAX_SYMBOL - MIN_SYMBOL) * Math.min(1, Math.max(0, similarity));
}

/** The time axis names months, so two ticks are never closer than one (no name twice). */
const MONTH_INTERVAL_MS = 28 * 24 * 60 * 60 * 1000;

/**
 * Options of the analogs scatter: X is the completion time, Y the time of the issue in the chosen unit,
 * the size of a point is its similarity and an excluded analog is an empty circle. The range of the
 * forecast is a band on the Y axis. Only layout: every number is the API's.
 */
export function buildAnalogsChartOptions(
  points: readonly ChartPoint[],
  band: ChartBand | null,
  colors: ChartColors,
  texts: ChartTexts,
): EChartsCoreOption {
  const data = points.map((point) => ({
    value: [point.completedAt, point.value],
    point,
    symbolSize: symbolSize(point.excluded ? 0 : point.similarity),
    itemStyle: point.excluded
      ? { color: 'transparent', borderColor: colors.outline, borderWidth: 2 }
      : { color: colors.primary, borderColor: colors.surface, borderWidth: 1 },
  }));

  return {
    animation: false,
    textStyle: { color: colors.onSurface },
    grid: { left: 16, right: 24, top: 24, bottom: 16 },
    tooltip: {
      ...tooltipBox(colors),
      trigger: 'item',
      formatter: (params: { data?: { point?: ChartPoint } }) => {
        const point = params.data?.point;
        return point === undefined ? '' : texts.tooltip(point);
      },
    },
    xAxis: {
      ...axisName(texts.axisTime, colors),
      type: 'time',
      minInterval: MONTH_INTERVAL_MS,
      axisLabel: {
        color: colors.onSurfaceVariant,
        formatter: (value: number) => formatMonth(new Date(value)),
        hideOverlap: true,
      },
      axisLine: { lineStyle: { color: colors.outline } },
      splitLine: { show: false },
    },
    yAxis: {
      ...axisName(texts.axisValue, colors),
      type: 'value',
      min: 0,
      axisLabel: { color: colors.onSurfaceVariant },
      axisLine: { show: true, lineStyle: { color: colors.outline } },
      splitLine: { lineStyle: { color: colors.outlineVariant } },
    },
    series: [
      {
        type: 'scatter',
        data,
        markArea:
          band === null
            ? undefined
            : {
                silent: true,
                itemStyle: { color: colors.band },
                label: {
                  show: true,
                  position: 'insideTopRight',
                  color: colors.onSurfaceVariant,
                  formatter: texts.range,
                },
                data: [[{ yAxis: band.from }, { yAxis: band.to }]],
              },
        markLine:
          band === null
            ? undefined
            : {
                silent: true,
                symbol: 'none',
                label: { show: false },
                lineStyle: { color: colors.primary, type: 'dashed', width: 1.5 },
                data: [{ yAxis: band.likely }],
              },
      },
    ],
  };
}
