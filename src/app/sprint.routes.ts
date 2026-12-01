import { Routes } from '@angular/router';
import { ForecastInputOptionsPort } from './application/forecasts/forecast-input-options.port';
import { ForecastInputOptionsStore } from './application/forecasts/forecast-input-options.store';
import { ForecastStore } from './application/forecasts/forecast.store';
import { ForecastsPort } from './application/forecasts/forecasts.port';
import { ProjectWorkdayPort } from './application/projects/project-workday.port';
import { BacklogPort } from './application/sprints/backlog.port';
import { SprintEditorStore } from './application/sprints/sprint-editor.store';
import { SprintPlansPort } from './application/sprints/sprint-plans.port';
import { SprintTasksStore } from './application/sprints/sprint-tasks.store';
import { BacklogAdapter } from './infrastructure/api/adapters/backlog.adapter';
import { ForecastInputOptionsAdapter } from './infrastructure/api/adapters/forecast-input-options.adapter';
import { ForecastsAdapter } from './infrastructure/api/adapters/forecasts.adapter';
import { ProjectWorkdayAdapter } from './infrastructure/api/adapters/project-workday.adapter';
import { SprintPlansAdapter } from './infrastructure/api/adapters/sprint-plans.adapter';
import { unsavedChangesGuard } from './presentation/shared/unsaved-changes.guard';

/**
 * Sprint planning (F13): the list of plans and the editor, with the adapters only they use. It also
 * provides what making forecasts needs (a task may be typed in by hand), so it does not depend on
 * the forecast pages having been opened.
 */
export const sprintRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: SprintPlansPort, useClass: SprintPlansAdapter },
      { provide: BacklogPort, useClass: BacklogAdapter },
      { provide: ForecastsPort, useClass: ForecastsAdapter },
      { provide: ForecastInputOptionsPort, useClass: ForecastInputOptionsAdapter },
      { provide: ProjectWorkdayPort, useClass: ProjectWorkdayAdapter },
      ForecastStore,
      ForecastInputOptionsStore,
      SprintTasksStore,
      SprintEditorStore,
    ],
    children: [
      {
        path: 'sprints',
        loadComponent: () =>
          import('./presentation/sprints/sprint-list.page').then((module) => module.SprintListPage),
        data: { requiresProject: true },
      },
      {
        path: 'sprints/new',
        loadComponent: () =>
          import('./presentation/sprints/sprint-editor.page').then(
            (module) => module.SprintEditorPage,
          ),
        canDeactivate: [unsavedChangesGuard],
        data: { requiresProject: true },
      },
      {
        path: 'sprints/:id',
        loadComponent: () =>
          import('./presentation/sprints/sprint-editor.page').then(
            (module) => module.SprintEditorPage,
          ),
        canDeactivate: [unsavedChangesGuard],
        data: { requiresProject: true },
      },
    ],
  },
];
