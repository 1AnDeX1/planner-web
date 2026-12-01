import { Routes } from '@angular/router';
import { CalibrationPort } from './application/analytics/calibration.port';
import { CalibrationStore } from './application/analytics/calibration.store';
import { EstimationAnalyticsPort } from './application/analytics/estimation-analytics.port';
import { EstimationStore } from './application/analytics/estimation.store';
import { TeamReviewPort } from './application/analytics/team-review.port';
import { TeamReviewStore } from './application/analytics/team-review.store';
import { TrustPort } from './application/analytics/trust.port';
import { TrustStore } from './application/analytics/trust.store';
import { AccuracyPort } from './application/feedback/accuracy.port';
import { AccuracyStore } from './application/feedback/accuracy.store';
import { ForecastStore } from './application/forecasts/forecast.store';
import { ForecastsPort } from './application/forecasts/forecasts.port';
import { ProjectWorkdayPort } from './application/projects/project-workday.port';
import { AccuracyAdapter } from './infrastructure/api/adapters/accuracy.adapter';
import { CalibrationAdapter } from './infrastructure/api/adapters/calibration.adapter';
import { EstimationAnalyticsAdapter } from './infrastructure/api/adapters/estimation-analytics.adapter';
import { ForecastsAdapter } from './infrastructure/api/adapters/forecasts.adapter';
import { ProjectWorkdayAdapter } from './infrastructure/api/adapters/project-workday.adapter';
import { TeamReviewAdapter } from './infrastructure/api/adapters/team-review.adapter';
import { TrustAdapter } from './infrastructure/api/adapters/trust.adapter';

/**
 * Analytics (F07, F14): its page, and the adapters (with the generated API client they pull in) and
 * stores that only this page uses. Loaded with the first visit, so neither these nor ECharts (the
 * charts load it on demand) are in the initial bundle. The stores are provided here, not in the
 * root, because a root store could not see the ports below.
 */
export const analyticsRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: TrustPort, useClass: TrustAdapter },
      { provide: EstimationAnalyticsPort, useClass: EstimationAnalyticsAdapter },
      { provide: CalibrationPort, useClass: CalibrationAdapter },
      { provide: TeamReviewPort, useClass: TeamReviewAdapter },
      // The user's own points of the calibration chart.
      { provide: AccuracyPort, useClass: AccuracyAdapter },
      // `ForecastStore` is asked for the unit and the working day of the project.
      { provide: ForecastsPort, useClass: ForecastsAdapter },
      { provide: ProjectWorkdayPort, useClass: ProjectWorkdayAdapter },
      TrustStore,
      EstimationStore,
      CalibrationStore,
      TeamReviewStore,
      AccuracyStore,
      ForecastStore,
    ],
    children: [
      {
        path: 'analytics',
        loadComponent: () =>
          import('./presentation/analytics/analytics.page').then((module) => module.AnalyticsPage),
        data: { requiresProject: true },
      },
    ],
  },
];
