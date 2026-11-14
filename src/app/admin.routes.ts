import { Routes } from '@angular/router';
import { AuditPort } from './application/admin/audit.port';
import { ComplexityPort } from './application/admin/complexity.port';
import { ForecastParametersPort } from './application/admin/forecast-parameters.port';
import { MembersPort } from './application/admin/members.port';
import { ProjectAdminPort } from './application/admin/project-admin.port';
import { TrackerLinksAdminPort } from './application/admin/tracker-links-admin.port';
import { ConnectionsPort } from './application/projects/connections.port';
import { ConnectionsStore } from './application/projects/connections.store';
import { DataQualityPort } from './application/projects/data-quality.port';
import { ProjectCalendarPort } from './application/projects/project-calendar.port';
import { ProjectsPort } from './application/projects/projects.port';
import { StatusesPort } from './application/projects/statuses.port';
import { SyncPort } from './application/projects/sync.port';
import { AuditAdapter } from './infrastructure/api/adapters/audit.adapter';
import { ProjectCalendarAdapter } from './infrastructure/api/adapters/calendar.adapter';
import { ComplexityAdapter } from './infrastructure/api/adapters/complexity.adapter';
import { ConnectionsAdapter } from './infrastructure/api/adapters/connections.adapter';
import { DataQualityAdapter } from './infrastructure/api/adapters/data-quality.adapter';
import { ForecastParametersAdapter } from './infrastructure/api/adapters/forecast-parameters.adapter';
import { MembersAdapter } from './infrastructure/api/adapters/members.adapter';
import { ProjectAdminAdapter } from './infrastructure/api/adapters/project-admin.adapter';
import { ProjectsAdapter } from './infrastructure/api/adapters/projects.adapter';
import { StatusesAdapter } from './infrastructure/api/adapters/statuses.adapter';
import { SyncAdapter } from './infrastructure/api/adapters/sync.adapter';
import { TrackerLinksAdminAdapter } from './infrastructure/api/adapters/tracker-links-admin.adapter';
import { roleGuard } from './presentation/auth/guards';
import { unsavedChangesGuard } from './presentation/shared/unsaved-changes.guard';

/**
 * Connections, the new-project wizard and the settings of a project (F05, F08). They and the
 * adapters (with the generated API services they pull in) that only they use are one lazy
 * feature, so none of it is in the initial bundle.
 *
 * `ConnectionsStore` is provided here, not in the root: a root store would be created in the root
 * injector, which cannot see the ports provided below. The stores of one project (statuses,
 * calendar, import, data quality, members, complexity, parameters, journal, settings) belong to their
 * pages.
 */
export const adminRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: ConnectionsPort, useClass: ConnectionsAdapter },
      { provide: ProjectsPort, useClass: ProjectsAdapter },
      { provide: StatusesPort, useClass: StatusesAdapter },
      { provide: ProjectCalendarPort, useClass: ProjectCalendarAdapter },
      { provide: SyncPort, useClass: SyncAdapter },
      { provide: DataQualityPort, useClass: DataQualityAdapter },
      { provide: MembersPort, useClass: MembersAdapter },
      { provide: TrackerLinksAdminPort, useClass: TrackerLinksAdminAdapter },
      { provide: ComplexityPort, useClass: ComplexityAdapter },
      { provide: ForecastParametersPort, useClass: ForecastParametersAdapter },
      { provide: AuditPort, useClass: AuditAdapter },
      { provide: ProjectAdminPort, useClass: ProjectAdminAdapter },
      ConnectionsStore,
    ],
    children: [
      {
        path: 'connections',
        loadComponent: () =>
          import('./presentation/admin/connections/connections.page').then(
            (module) => module.ConnectionsPage,
          ),
      },
      {
        path: 'projects/new',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./presentation/admin/wizard/project-wizard.page').then(
            (module) => module.ProjectWizardPage,
          ),
      },
      {
        // Only a team lead of the project in the address may open its settings.
        path: 'projects/:projectId',
        canActivate: [roleGuard],
        data: { requiresRole: 'teamLead' },
        children: [
          {
            path: 'statuses',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./presentation/admin/statuses/statuses.page').then(
                (module) => module.StatusesPage,
              ),
          },
          {
            path: 'calendar',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./presentation/admin/calendar/calendar.page').then(
                (module) => module.CalendarPage,
              ),
          },
          {
            path: 'data-quality',
            loadComponent: () =>
              import('./presentation/admin/data-quality/data-quality.page').then(
                (module) => module.DataQualityPage,
              ),
          },
          {
            path: 'sync',
            loadComponent: () =>
              import('./presentation/admin/sync/sync.page').then((module) => module.SyncPage),
          },
          {
            path: 'members',
            loadComponent: () =>
              import('./presentation/admin/members/members.page').then(
                (module) => module.MembersPage,
              ),
          },
          {
            path: 'complexity',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./presentation/admin/complexity/complexity.page').then(
                (module) => module.ComplexityPage,
              ),
          },
          {
            path: 'parameters',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./presentation/admin/parameters/parameters.page').then(
                (module) => module.ParametersPage,
              ),
          },
          {
            path: 'audit',
            loadComponent: () =>
              import('./presentation/admin/audit/audit.page').then((module) => module.AuditPage),
          },
          {
            path: 'settings',
            loadComponent: () =>
              import('./presentation/admin/settings/settings.page').then(
                (module) => module.SettingsPage,
              ),
          },
        ],
      },
    ],
  },
];
