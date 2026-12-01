// Only what the charts of a sprint plan need is registered, and this file is loaded on demand (see
// `SprintChartComponent`), so ECharts stays out of the main bundle.
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

use([BarChart, LineChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer]);

export { init };
