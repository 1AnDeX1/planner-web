import { Routes } from '@angular/router';
import { authGuard, guestGuard, registrationGuard } from './presentation/auth/guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./presentation/auth/login/login.page').then((module) => module.LoginPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard, registrationGuard],
    loadComponent: () =>
      import('./presentation/auth/register/register.page').then((module) => module.RegisterPage),
  },
  {
    // Public diagnostics page from F01.
    path: 'status',
    loadComponent: () =>
      import('./presentation/api-status/api-status.page').then((module) => module.ApiStatusPage),
  },
  {
    path: '403',
    loadComponent: () =>
      import('./presentation/errors/status-error.page').then((module) => module.StatusErrorPage),
    data: {
      titleKey: 'errorPages.forbidden.title',
      messageKey: 'errorPages.forbidden.message',
      icon: 'lock',
    },
  },
  {
    path: '404',
    loadComponent: () =>
      import('./presentation/errors/status-error.page').then((module) => module.StatusErrorPage),
    data: {
      titleKey: 'errorPages.notFound.title',
      messageKey: 'errorPages.notFound.message',
      icon: 'search_off',
    },
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./presentation/shell/shell.component').then((module) => module.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        // The overview (F14), the first page, and its adapters are one lazy feature.
        path: '',
        loadChildren: () => import('./overview.routes').then((module) => module.overviewRoutes),
      },
      {
        // The forecast pages (F03, F04) and their adapters are one lazy feature.
        path: '',
        loadChildren: () => import('./forecast.routes').then((module) => module.forecastRoutes),
      },
      {
        // Sprint planning (F13) and its adapters and stores are one lazy feature.
        path: '',
        loadChildren: () => import('./sprint.routes').then((module) => module.sprintRoutes),
      },
      {
        // Analytics (F07) and its adapters and stores are one lazy feature; ECharts loads with it.
        path: '',
        loadChildren: () => import('./analytics.routes').then((module) => module.analyticsRoutes),
      },
      {
        // The profile (F06) and its adapters are one lazy feature.
        path: '',
        loadChildren: () => import('./profile.routes').then((module) => module.profileRoutes),
      },
      {
        // Connections, the new-project wizard and project settings (F05, F08) are one lazy feature.
        path: 'admin',
        loadChildren: () => import('./admin.routes').then((module) => module.adminRoutes),
      },
    ],
  },
  { path: '**', redirectTo: '404' },
];
