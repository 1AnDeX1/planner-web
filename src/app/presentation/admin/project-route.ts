import { Signal, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { SessionStore } from '../../application/auth/session.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { isTeamLead } from '../../domain/auth/membership';

/** The `:projectId` of the settings route; the address is the source of truth for the page. */
export function routeProjectId(): Signal<string | null> {
  const route = inject(ActivatedRoute);
  return toSignal(route.paramMap.pipe(map((params) => params.get('projectId'))), {
    initialValue: route.snapshot.paramMap.get('projectId'),
  });
}

/** The name of the project of the address, from the memberships of the user (null while unknown). */
export function projectNameOf(projectId: Signal<string | null>): Signal<string | null> {
  const session = inject(SessionStore);
  return computed(
    () => session.memberships().find((item) => item.projectId === projectId())?.projectName ?? null,
  );
}

/**
 * Settings pages belong to one project. When the user picks another project in the top bar the
 * page follows: the same section of the new project when they lead it, otherwise the forecast
 * page. (`roleGuard` makes the project of the address the active one when the page opens, so the
 * two agree from the start.)
 */
export function followActiveProject(projectId: Signal<string | null>): void {
  const projects = inject(ProjectContextStore);
  const session = inject(SessionStore);
  const router = inject(Router);
  const route = inject(ActivatedRoute);
  const section = route.snapshot.routeConfig?.path ?? '';

  effect(() => {
    const active = projects.activeProjectId();
    const current = projectId();
    if (active === null || current === null || active === current) {
      return;
    }
    untracked(() => {
      const membership = session.memberships().find((item) => item.projectId === active) ?? null;
      void router.navigate(
        isTeamLead(membership) ? ['/admin', 'projects', active, section] : ['/forecast'],
      );
    });
  });
}
