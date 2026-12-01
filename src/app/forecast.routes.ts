import { Routes } from '@angular/router';
import { AccuracyPort } from './application/feedback/accuracy.port';
import { ForecastExportPort } from './application/feedback/forecast-export.port';
import { IssueCreationStore } from './application/feedback/issue-creation.store';
import { SeenResultsStoragePort } from './application/feedback/seen-results-storage.port';
import { TrackerIssuePort } from './application/feedback/tracker-issue.port';
import { ForecastInputOptionsPort } from './application/forecasts/forecast-input-options.port';
import { ForecastInputOptionsStore } from './application/forecasts/forecast-input-options.store';
import { ForecastStore } from './application/forecasts/forecast.store';
import { ForecastsPort } from './application/forecasts/forecasts.port';
import { IssuesPort } from './application/forecasts/issues.port';
import { ProjectWorkdayPort } from './application/projects/project-workday.port';
import { AccuracyAdapter } from './infrastructure/api/adapters/accuracy.adapter';
import { ForecastExportAdapter } from './infrastructure/api/adapters/forecast-export.adapter';
import { ForecastInputOptionsAdapter } from './infrastructure/api/adapters/forecast-input-options.adapter';
import { TrackerIssueAdapter } from './infrastructure/api/adapters/tracker-issue.adapter';
import { SeenResultsStorageAdapter } from './infrastructure/storage/seen-results-storage.adapter';
import { ForecastsAdapter } from './infrastructure/api/adapters/forecasts.adapter';
import { IssuesAdapter } from './infrastructure/api/adapters/issues.adapter';
import { ProjectWorkdayAdapter } from './infrastructure/api/adapters/project-workday.adapter';

/**
 * The forecast feature: its pages, and the adapters (with the generated API services they pull in)
 * that only these pages use. Loaded with the first forecast page, so none of it is in the initial
 * bundle. The root keeps only what every page needs: sign-in, the session and `meta`.
 *
 * `ForecastStore` and `ForecastInputOptionsStore` are provided here too: a root-provided store would be created
 * in the root injector, which cannot see the ports provided below.
 */
export const forecastRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: ForecastsPort, useClass: ForecastsAdapter },
      { provide: IssuesPort, useClass: IssuesAdapter },
      { provide: ForecastInputOptionsPort, useClass: ForecastInputOptionsAdapter },
      { provide: ProjectWorkdayPort, useClass: ProjectWorkdayAdapter },
      { provide: TrackerIssuePort, useClass: TrackerIssueAdapter },
      // "My forecasts" shows the API's accuracy figures above the list and marks new results.
      { provide: AccuracyPort, useClass: AccuracyAdapter },
      { provide: SeenResultsStoragePort, useClass: SeenResultsStorageAdapter },
      { provide: ForecastExportPort, useClass: ForecastExportAdapter },
      ForecastStore,
      ForecastInputOptionsStore,
      IssueCreationStore,
    ],
    children: [
      {
        path: 'forecast',
        loadComponent: () =>
          import('./presentation/forecast/forecast-form.page').then(
            (module) => module.ForecastFormPage,
          ),
        data: { requiresProject: true },
      },
      {
        // "My forecasts" (F06): the user's own forecasts of the active project.
        path: 'forecasts',
        loadComponent: () =>
          import('./presentation/my-forecasts/my-forecasts.page').then(
            (module) => module.MyForecastsPage,
          ),
        data: { requiresProject: true },
      },
      {
        // The result of one forecast (F03); F04 and F06 extend this page, the path stays.
        path: 'forecasts/:id',
        loadComponent: () =>
          import('./presentation/forecast/forecast-result.page').then(
            (module) => module.ForecastResultPage,
          ),
        data: { requiresProject: true },
      },
    ],
  },
];
