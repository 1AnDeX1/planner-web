import { ChartColors } from './chart-colors';

/**
 * The title of a chart axis, written the same way on every chart: centred along its axis, in the
 * quieter text colour. ECharts moves it clear of the labels and keeps it inside the figure.
 */
export function axisName(name: string, colors: ChartColors) {
  return {
    name,
    nameLocation: 'middle' as const,
    nameGap: 12,
    nameTextStyle: { color: colors.onSurfaceVariant },
  };
}

/** The box of a tooltip follows the theme too (ECharts draws a white one by default). */
export function tooltipBox(colors: ChartColors) {
  return {
    confine: true,
    backgroundColor: colors.surface,
    borderColor: colors.outline,
    textStyle: { color: colors.onSurface },
  };
}
