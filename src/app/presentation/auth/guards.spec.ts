import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { AuthPort } from '../../application/auth/auth.port';
import { ActiveProjectStoragePort } from '../../application/projects/active-project-storage.port';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { MetaPort } from '../../application/system/meta.port';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { ME_DEVELOPER, TEST_PASSWORD } from '../../../testing/fixtures/auth';
import { OTHER_PROJECT_ID, PROJECT_ID } from '../../../testing/fixtures/forecast';
import { MemoryActiveProjectStorage, portOf } from '../../../testing/store-kit';
import { SessionStore } from '../../application/auth/session.store';
import { authGuard, guestGuard, registrationGuard, roleGuard } from './guards';

describe('[UC-08] route guards', () => {
  let auth: FakeAuthPort;
  let registrationEnabled: boolean | Error;

  beforeEach(() => {
    auth = new FakeAuthPort();
    registrationEnabled = true;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthPort, useValue: auth },
        { provide: ActiveProjectStoragePort, useValue: new MemoryActiveProjectStorage() },
        portOf(MetaPort, {
          getMeta: async () => {
            if (registrationEnabled instanceof Error) {
              throw registrationEnabled;
            }
            return { engine: 'cluster', registrationEnabled, trackers: [] };
          },
        }),
      ],
    });
  });

  const run = async (
    guard: CanActivateFn,
    url = '/',
    route: Partial<ActivatedRouteSnapshot> = {},
  ) => {
    const snapshot = {
      data: {},
      paramMap: convertToParamMap({}),
      ...route,
    } as ActivatedRouteSnapshot;
    const result = await TestBed.runInInjectionContext(() =>
      guard(snapshot, { url } as RouterStateSnapshot),
    );
    return result instanceof UrlTree ? result.toString() : result;
  };
  const signIn = () => TestBed.inject(SessionStore).login({ email: 'x', password: TEST_PASSWORD });
  const settings = (projectId: string | null) => ({
    data: { requiresRole: 'teamLead' },
    paramMap: convertToParamMap(projectId === null ? {} : { projectId }),
  });

  it('sends an anonymous visitor to the login page and remembers where they were going', async () => {
    await expect(run(authGuard, '/forecasts/7')).resolves.toBe('/login?returnUrl=%2Fforecasts%2F7');
  });

  it('does not remember the start page', async () => {
    await expect(run(authGuard, '/')).resolves.toBe('/login');
  });

  it('lets a restored session in', async () => {
    auth.hasSession = true;

    await expect(run(authGuard, '/forecasts')).resolves.toBe(true);
  });

  it('keeps a signed-in user away from the login page', async () => {
    auth.hasSession = true;

    await expect(run(guestGuard)).resolves.toBe('/');
  });

  it('shows the login page to a visitor', async () => {
    await expect(run(guestGuard)).resolves.toBe(true);
  });

  it('opens the settings of a project to its team lead and makes it active', async () => {
    await signIn();

    await expect(run(roleGuard, '/', settings(PROJECT_ID))).resolves.toBe(true);
    expect(TestBed.inject(ProjectContextStore).activeProjectId()).toBe(PROJECT_ID);
  });

  it('refuses a developer the settings of a project', async () => {
    auth.me = ME_DEVELOPER;
    await signIn();

    await expect(run(roleGuard, '/', settings(PROJECT_ID))).resolves.toBe('/403');
  });

  it('checks the role in the project of the address, not in the active one', async () => {
    await signIn();

    await expect(run(roleGuard, '/', settings(OTHER_PROJECT_ID))).resolves.toBe('/403');
  });

  it('refuses someone who is not a member of the project', async () => {
    await signIn();

    await expect(run(roleGuard, '/', settings('not-mine'))).resolves.toBe('/403');
  });

  it('checks the active project on a route without a project', async () => {
    await signIn();
    await expect(run(roleGuard, '/', settings(null))).resolves.toBe(true);

    TestBed.inject(ProjectContextStore).setActive(OTHER_PROJECT_ID);

    await expect(run(roleGuard, '/', settings(null))).resolves.toBe('/403');
  });

  it('lets a route without a required role through', async () => {
    await expect(run(roleGuard)).resolves.toBe(true);
  });

  it('opens the registration only while the server says it is open', async () => {
    await expect(run(registrationGuard)).resolves.toBe(true);
  });

  it.each([
    ['closed', false],
    ['unknown', new Error('offline')],
  ])('sends to the login page when the registration is %s', async (_state, value) => {
    registrationEnabled = value;

    await expect(run(registrationGuard)).resolves.toBe('/login');
  });
});
