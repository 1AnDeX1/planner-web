import { Routes } from '@angular/router';
import { FacetsPort } from './application/forecasts/facets.port';
import { FacetsStore } from './application/forecasts/facets.store';
import { ForecastStore } from './application/forecasts/forecast.store';
import { ForecastsPort } from './application/forecasts/forecasts.port';
import { IssuesPort } from './application/forecasts/issues.port';
import { ProjectCalendarPort } from './application/projects/project-calendar.port';
import { FacetsAdapter } from './infrastructure/api/adapters/facets.adapter';
import { ForecastsAdapter } from './infrastructure/api/adapters/forecasts.adapter';
import { IssuesAdapter } from './infrastructure/api/adapters/issues.adapter';
import { ProjectCalendarAdapter } from './infrastructure/api/adapters/calendar.adapter';

/**
 * The forecast feature: its pages, and the adapters (with the generated API services they pull in)
 * that only these pages use. Loaded with the first forecast page, so none of it is in the initial
 * bundle. The root keeps only what every page needs: sign-in, the session and `meta`.
 *
 * `ForecastStore` and `FacetsStore` are provided here too: a root-provided store would be created
 * in the root injector, which cannot see the ports provided below.
 */
export const forecastRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: ForecastsPort, useClass: ForecastsAdapter },
      { provide: IssuesPort, useClass: IssuesAdapter },
      { provide: FacetsPort, useClass: FacetsAdapter },
      { provide: ProjectCalendarPort, useClass: ProjectCalendarAdapter },
      ForecastStore,
      FacetsStore,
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
