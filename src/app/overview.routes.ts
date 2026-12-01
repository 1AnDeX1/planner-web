import { Routes } from '@angular/router';
import { AccuracyPort } from './application/feedback/accuracy.port';
import { ForecastStore } from './application/forecasts/forecast.store';
import { ForecastsPort } from './application/forecasts/forecasts.port';
import { OverviewPort } from './application/overview/overview.port';
import { ProjectWorkdayPort } from './application/projects/project-workday.port';
import { SyncPort } from './application/projects/sync.port';
import { AccuracyAdapter } from './infrastructure/api/adapters/accuracy.adapter';
import { ForecastsAdapter } from './infrastructure/api/adapters/forecasts.adapter';
import { OverviewAdapter } from './infrastructure/api/adapters/overview.adapter';
import { ProjectWorkdayAdapter } from './infrastructure/api/adapters/project-workday.adapter';
import { SyncAdapter } from './infrastructure/api/adapters/sync.adapter';

/**
 * The overview (F14), the first page, and the adapters it uses: its own answer, the user's accuracy
 * share, the import a team lead may start, and the working day for durations in days.
 */
export const overviewRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: OverviewPort, useClass: OverviewAdapter },
      { provide: AccuracyPort, useClass: AccuracyAdapter },
      { provide: SyncPort, useClass: SyncAdapter },
      // `ForecastStore` is asked for the unit and the working day of the project.
      { provide: ForecastsPort, useClass: ForecastsAdapter },
      { provide: ProjectWorkdayPort, useClass: ProjectWorkdayAdapter },
      ForecastStore,
    ],
    children: [
      {
        path: 'overview',
        loadComponent: () =>
          import('./presentation/overview/overview.page').then((module) => module.OverviewPage),
        data: { requiresProject: true },
      },
    ],
  },
];
