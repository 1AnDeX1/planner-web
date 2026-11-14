import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { SessionStore } from '../../application/auth/session.store';
import { MetaStore } from '../../application/system/meta.store';
import { hasRole } from '../../domain/auth/membership';
import { isProjectRole } from '../../domain/auth/role';
import { sanitizeReturnUrl } from '../../domain/auth/return-url';

/** Waits for the session restore; anonymous users go to `/login?returnUrl=<where they were going>`. */
export const authGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const session = inject(SessionStore);
  const router = inject(Router);
  await session.restore();
  if (session.status() === 'authenticated') {
    return true;
  }
  const returnUrl = sanitizeReturnUrl(state.url);
  return router.createUrlTree(['/login'], {
    queryParams: returnUrl !== null && returnUrl !== '/' ? { returnUrl } : {},
  });
};

/** Keeps signed-in users away from `/login` and `/register`. */
export const guestGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const session = inject(SessionStore);
  const router = inject(Router);
  await session.restore();
  return session.status() === 'authenticated' ? router.createUrlTree(['/']) : true;
};

/**
 * `data: { requiresRole: 'teamLead' }` is checked against the user's role in a project:
 * - on a route with `:projectId`, the role in THAT project (a team lead of A must not open the
 *   settings of B, where they are a developer); passing makes the project the active one, and a
 *   user who is not a member of it goes to `/403`;
 * - elsewhere, the role in the ACTIVE project.
 * The server has the last word; this only avoids showing pages the user cannot use.
 */
export const roleGuard: CanActivateFn = (route): boolean | UrlTree => {
  const required: unknown = route.data['requiresRole'];
  if (!isProjectRole(required)) {
    return true;
  }
  const router = inject(Router);
  const projectId = route.paramMap.get('projectId');
  if (projectId === null) {
    const membership = inject(ProjectContextStore).activeMembership();
    return hasRole(membership, required) ? true : router.createUrlTree(['/403']);
  }
  const membership =
    inject(SessionStore)
      .memberships()
      .find((item) => item.projectId === projectId) ?? null;
  if (!hasRole(membership, required)) {
    return router.createUrlTree(['/403']);
  }
  inject(ProjectContextStore).setActive(projectId);
  return true;
};

/**
 * `/register` exists only while the server says registration is open (`meta.registrationEnabled`);
 * otherwise (or when that cannot be learned) the user goes to `/login`. The server enforces it anyway
 * (`auth.registration_disabled`): this only avoids showing a form that cannot work.
 */
export const registrationGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const meta = inject(MetaStore);
  const router = inject(Router);
  if (meta.status() !== 'ready') {
    await meta.load();
  }
  return meta.registrationOpen() ? true : router.createUrlTree(['/login']);
};
