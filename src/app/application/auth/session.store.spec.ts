import { Injectable, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { ME_DEVELOPER, ME_LEAD, TEST_PASSWORD } from '../../../testing/fixtures/auth';
import { OTHER_PROJECT_ID, PROJECT_ID } from '../../../testing/fixtures/forecast';
import { deferred } from '../../../testing/deferred';
import { MemoryActiveProjectStorage, configureStores, signIn } from '../../../testing/store-kit';
import { ActiveProjectStoragePort } from '../projects/active-project-storage.port';
import { ProjectContextStore } from '../projects/project-context.store';
import { RefreshCoordinator } from './refresh-coordinator';
import { resetOnUserChange } from './reset-on-user-change';
import { SessionStore } from './session.store';

describe('[UC-08] SessionStore', () => {
  let auth: FakeAuthPort;
  let session: SessionStore;

  beforeEach(() => {
    auth = configureStores();
    session = TestBed.inject(SessionStore);
  });

  const credentials = { email: 'lead@demo.local', password: TEST_PASSWORD };

  it('starts unknown', () => {
    expect(session.status()).toBe('unknown');
    expect(session.accessToken()).toBeNull();
  });

  it('restores a session from the refresh cookie and loads the profile', async () => {
    auth.hasSession = true;

    await session.restore();

    expect(session.status()).toBe('authenticated');
    expect(session.accessToken()).toBe('access-1');
    expect(session.memberships()).toEqual(ME_LEAD.memberships);
    expect(session.error()).toBeNull();
  });

  it('restores once for any number of callers', async () => {
    auth.hasSession = true;

    await Promise.all([session.restore(), session.restore(), session.restore()]);

    expect(auth.refreshCount).toBe(1);
  });

  it('is simply anonymous without a cookie', async () => {
    await session.restore();

    expect(session.status()).toBe('anonymous');
    expect(session.error()).toBeNull();
  });

  it('remembers why a restore failed for another reason', async () => {
    auth.refreshFailure = new AppError({ status: 0, code: 'network.unavailable' });

    await session.restore();

    expect(session.status()).toBe('anonymous');
    expect(session.error()?.code).toBe('network.unavailable');
  });

  it('keeps the token in memory only', async () => {
    await session.login(credentials);

    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(stored).not.toContain('access-');
    expect(document.cookie).not.toContain('access-');
  });

  it('signs in with the right password', async () => {
    await session.login(credentials);

    expect(session.status()).toBe('authenticated');
    expect(session.user()?.displayName).toBe('Lead User');
  });

  it('stays anonymous with a wrong password and throws the error', async () => {
    await expect(session.login({ ...credentials, password: 'no' })).rejects.toMatchObject({
      code: 'auth.invalid_credentials',
    });
    expect(session.status()).toBe('unknown');
    expect(session.accessToken()).toBeNull();
  });

  it('ends the session when the profile cannot be read after signing in', async () => {
    auth.profileFailure = new AppError({ status: 500, code: 'http.500' });

    await expect(session.login(credentials)).rejects.toMatchObject({ status: 500 });

    expect(session.status()).toBe('anonymous');
    expect(session.accessToken()).toBeNull();
  });

  it('signs a new user in by registering', async () => {
    auth.me = { user: { id: 'x', displayName: 'X' }, memberships: [] };

    await session.register({ ...credentials, displayName: 'New Person' });

    expect(session.status()).toBe('authenticated');
    expect(session.user()?.displayName).toBe('New Person');
  });

  it.each([null, new AppError({ status: 0, code: 'network.unavailable' })])(
    'clears everything on sign-out, also when the server fails (%s)',
    async (failure) => {
      await session.login(credentials);
      auth.logoutFailure = failure;

      await session.logout();

      expect(session.status()).toBe('anonymous');
      expect(session.accessToken()).toBeNull();
      expect(session.user()).toBeNull();
      expect(session.memberships()).toEqual([]);
    },
  );

  it('forgets one project and reloads the memberships on demand', async () => {
    await session.login(credentials);

    session.forgetProject(OTHER_PROJECT_ID);
    expect(session.memberships().map((item) => item.projectId)).toEqual([PROJECT_ID]);

    auth.me = ME_DEVELOPER;
    await session.reloadMemberships();
    expect(session.memberships()).toEqual(ME_DEVELOPER.memberships);
  });
});

describe('[UC-08] RefreshCoordinator', () => {
  it('starts one refresh for callers that come while it runs', async () => {
    const answer = deferred<string>();
    /** Mock: the number of starts is the expectation of the test. */
    const start = vi.fn(() => answer.promise);
    const coordinator = new RefreshCoordinator<string>();

    const first = coordinator.run(start);
    const second = coordinator.run(start);
    answer.resolve('token');

    await expect(first).resolves.toBe('token');
    await expect(second).resolves.toBe('token');
    expect(start).toHaveBeenCalledOnce();
  });

  it('starts again after the shared refresh has failed', async () => {
    const start = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce('token');
    const coordinator = new RefreshCoordinator<string>();

    await expect(coordinator.run(start)).rejects.toThrow('offline');
    await expect(coordinator.run(start)).resolves.toBe('token');
    expect(start).toHaveBeenCalledTimes(2);
  });
});

describe('[UC-08] data of one user never reaches the next', () => {
  const reset = vi.fn();

  @Injectable()
  class PrivateStore {
    readonly data = signal('secret');
    constructor() {
      resetOnUserChange(inject(SessionStore), reset);
    }
  }

  it('resets when the user signs out or another one signs in', async () => {
    reset.mockClear();
    const auth = configureStores([PrivateStore]);
    const session = await signIn();
    TestBed.inject(PrivateStore);
    TestBed.tick();
    expect(reset).not.toHaveBeenCalled();

    await session.logout();
    TestBed.tick();
    expect(reset).toHaveBeenCalledTimes(1);

    auth.me = ME_DEVELOPER;
    await signIn();
    expect(reset).toHaveBeenCalledTimes(2);
  });
});

describe('[UC-08] ProjectContextStore', () => {
  const setup = async (stored: string | null) => {
    const storage = new MemoryActiveProjectStorage(stored);
    configureStores([{ provide: ActiveProjectStoragePort, useValue: storage }]);
    const session = await signIn();
    return { storage, session, context: TestBed.inject(ProjectContextStore) };
  };

  it('takes the remembered project', async () => {
    const { context } = await setup(OTHER_PROJECT_ID);

    expect(context.activeProjectId()).toBe(OTHER_PROJECT_ID);
    expect(context.activeMembership()?.role).toBe('developer');
  });

  it('falls back to the first project for a stale id', async () => {
    const { context } = await setup('gone');

    expect(context.activeProjectId()).toBe(PROJECT_ID);
  });

  it('remembers a choice and ignores a project the user is not a member of', async () => {
    const { context, storage } = await setup(null);

    context.setActive(OTHER_PROJECT_ID);
    context.setActive('not-mine');

    expect(context.activeProjectId()).toBe(OTHER_PROJECT_ID);
    expect(storage.value).toBe(OTHER_PROJECT_ID);
  });

  it('has no project for a user without memberships', async () => {
    const { context, session } = await setup(null);

    session.forgetProject(PROJECT_ID);
    session.forgetProject(OTHER_PROJECT_ID);

    expect(context.activeProjectId()).toBeNull();
  });
});
