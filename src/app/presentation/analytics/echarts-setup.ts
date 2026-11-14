// Only what the analytics charts need is registered, and this file is loaded on demand (see
// `provideEchartsCore` in the chart components), so ECharts stays out of the main bundle.
import { BarChart } from 'echarts/charts';
import { GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

use([BarChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer]);

export { init };
