import { Routes } from '@angular/router';
import { EstimationAnalyticsPort } from './application/analytics/estimation-analytics.port';
import { EstimationStore } from './application/analytics/estimation.store';
import { TrustPort } from './application/analytics/trust.port';
import { TrustStore } from './application/analytics/trust.store';
import { EstimationAnalyticsAdapter } from './infrastructure/api/adapters/estimation-analytics.adapter';
import { TrustAdapter } from './infrastructure/api/adapters/trust.adapter';

/**
 * Analytics (F07): its page, and the adapters (with the generated API client they pull in) and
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
      TrustStore,
      EstimationStore,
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
