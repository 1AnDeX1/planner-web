import { Routes } from '@angular/router';
import { AccuracyPort } from './application/feedback/accuracy.port';
import { AccuracyStore } from './application/feedback/accuracy.store';
import { TrackerLinksPort } from './application/feedback/tracker-links.port';
import { TrackerLinksStore } from './application/feedback/tracker-links.store';
import { AccuracyAdapter } from './infrastructure/api/adapters/accuracy.adapter';
import { TrackerLinksAdapter } from './infrastructure/api/adapters/tracker-links.adapter';

/**
 * The profile (F06): its page, and the adapters (with the generated API services they pull in)
 * that only this page uses. Loaded with the first visit, so none of it is in the initial bundle.
 * The stores are provided here because a root-provided store could not see the ports below.
 */
export const profileRoutes: Routes = [
  {
    path: '',
    providers: [
      { provide: TrackerLinksPort, useClass: TrackerLinksAdapter },
      { provide: AccuracyPort, useClass: AccuracyAdapter },
      TrackerLinksStore,
      AccuracyStore,
    ],
    children: [
      {
        path: 'profile',
        loadComponent: () =>
          import('./presentation/profile/profile.page').then((module) => module.ProfilePage),
      },
    ],
  },
];
