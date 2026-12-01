import { TestBed } from '@angular/core/testing';
import { ForecastParameterSettings } from '../../domain/admin/forecast-parameters';
import { Member } from '../../domain/admin/member';
import { NO_AUDIT_FILTERS } from '../../domain/admin/audit';
import { AppError } from '../../domain/common/app-error';
import { Project } from '../../domain/projects/project';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { ME_LEAD } from '../../../testing/fixtures/auth';
import { OTHER_PROJECT_ID, PROJECT_ID } from '../../../testing/fixtures/forecast';
import {
  MemoryActiveProjectStorage,
  configureStores,
  portOf,
  signIn,
} from '../../../testing/store-kit';
import { SessionStore } from '../auth/session.store';
import { ActiveProjectStoragePort } from '../projects/active-project-storage.port';
import { ProjectContextStore } from '../projects/project-context.store';
import { ProjectsPort } from '../projects/projects.port';
import { AuditPort } from './audit.port';
import { AUDIT_PAGE_SIZE, AuditStore } from './audit.store';
import { ForecastParametersPort } from './forecast-parameters.port';
import { ForecastParametersStore } from './forecast-parameters.store';
import { MembersPort } from './members.port';
import { MembersStore } from './members.store';
import { ProjectAdminPort } from './project-admin.port';
import { ProjectAdminStore } from './project-admin.store';
import { TrackerLinksAdminPort } from './tracker-links-admin.port';

const serverError = () => new AppError({ status: 500, code: 'http.500' });
const member = (userId: string, role: Member['role']): Member => ({
  userId,
  displayName: userId,
  email: `${userId}@example.test`,
  role,
  addedAt: new Date('2026-01-01T00:00:00Z'),
});

describe('[UC-08] MembersStore: members and their roles', () => {
  const members = {
    list: vi.fn<MembersPort['list']>(),
    add: vi.fn<MembersPort['add']>(),
    changeRole: vi.fn<MembersPort['changeRole']>(),
    remove: vi.fn<MembersPort['remove']>(),
  };
  const links = {
    list: vi.fn<TrackerLinksAdminPort['list']>(),
    revoke: vi.fn<TrackerLinksAdminPort['revoke']>(),
  };
  let auth: FakeAuthPort;
  let store: MembersStore;
  const me = ME_LEAD.user.id;

  beforeEach(async () => {
    members.list
      .mockReset()
      .mockResolvedValue([member('dev', 'developer'), member(me, 'teamLead')]);
    members.add.mockReset().mockResolvedValue(member('new', 'developer'));
    members.changeRole.mockReset().mockImplementation(async (_p, id, role) => member(id, role));
    members.remove.mockReset().mockResolvedValue(undefined);
    links.list.mockReset().mockResolvedValue(['dev']);
    links.revoke.mockReset().mockResolvedValue(undefined);
    auth = configureStores([
      MembersStore,
      portOf(MembersPort, members),
      portOf(TrackerLinksAdminPort, links),
    ]);
    await signIn();
    store = TestBed.inject(MembersStore);
    await store.load(PROJECT_ID);
  });

  it('lists team leads first, with the confirmed accounts', () => {
    expect(store.status()).toBe('ready');
    expect(store.members().map((item) => item.userId)).toEqual([me, 'dev']);
    expect(store.linkedUserIds()?.has('dev')).toBe(true);
    expect(store.isLast(me)).toBe(true);
  });

  it('shows the members although the accounts could not be read', async () => {
    links.list.mockRejectedValue(serverError());

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(store.linkedUserIds()).toBeNull();
  });

  it('fails when the members cannot be read', async () => {
    members.list.mockRejectedValue(serverError());

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
  });

  it('adds a member by a trimmed e-mail address', async () => {
    await store.add('  new@example.test ', 'developer');

    expect(members.add).toHaveBeenCalledExactlyOnceWith(
      PROJECT_ID,
      'new@example.test',
      'developer',
    );
    expect(store.members()).toHaveLength(3);
  });

  it('keeps no e-mail address in the browser', async () => {
    await store.add('new@example.test', 'developer');

    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('@');
  });

  it('returns a refused addition', async () => {
    members.add.mockRejectedValue(new AppError({ status: 404, code: 'member.user_not_found' }));

    await expect(store.add('x@example.test', 'developer')).resolves.toMatchObject({
      ok: false,
      error: { code: 'member.user_not_found' },
    });
  });

  it('changes the role of another member without leaving', async () => {
    await expect(store.changeRole('dev', 'teamLead')).resolves.toEqual({
      ok: true,
      value: { own: false, lostTeamLead: false },
    });
    expect(store.busyUserId()).toBeNull();
  });

  it('reloads the memberships after the user lowered their own role', async () => {
    auth.me = {
      ...ME_LEAD,
      memberships: [{ projectId: PROJECT_ID, projectName: 'Demo Shop', role: 'developer' }],
    };

    await expect(store.changeRole(me, 'developer')).resolves.toMatchObject({
      value: { own: true, lostTeamLead: true },
    });
  });

  it('trusts the confirmed role when the memberships cannot be reloaded', async () => {
    auth.profileFailure = serverError();

    await expect(store.changeRole(me, 'developer')).resolves.toMatchObject({
      value: { own: true, lostTeamLead: true },
    });
  });

  it('keeps the list when the server protects the last team lead', async () => {
    members.changeRole.mockRejectedValue(
      new AppError({ status: 409, code: 'member.last_team_lead' }),
    );

    await expect(store.changeRole(me, 'developer')).resolves.toMatchObject({ ok: false });
    expect(store.members()[0].role).toBe('teamLead');
  });

  it('removes a member', async () => {
    await store.remove('dev');

    expect(store.members().map((item) => item.userId)).toEqual([me]);
  });

  it('forgets the project after the user left it', async () => {
    auth.profileFailure = serverError();

    await expect(store.remove(me)).resolves.toMatchObject({ value: { own: true } });

    const memberships = TestBed.inject(SessionStore).memberships();
    expect(memberships.map((item) => item.projectId)).not.toContain(PROJECT_ID);
  });

  it('takes a confirmed account away', async () => {
    await store.revokeLink('dev');

    expect(store.linkedUserIds()?.has('dev')).toBe(false);
  });
});

describe('[UC-09] ForecastParametersStore', () => {
  const settings: ForecastParameterSettings = {
    engine: 'cluster',
    values: { alphaText: 0.5, alphaLabels: 0.3, alphaArea: 0.2, nMin: 5, seed: 1 },
    defaults: { alphaText: 0.5, alphaLabels: 0.3, alphaArea: 0.2, nMin: 5, seed: 1 },
    bounds: {
      nMin: { min: 1, max: 50, minExclusive: false, maxExclusive: false, mustBeLessThan: null },
    },
    textMode: 'words',
    defaultTextMode: 'words',
    availableTextModes: ['words', 'claude'],
    textIndex: { mode: 'words', extracted: 0, eligible: 10 },
  };
  const get = vi.fn<ForecastParametersPort['get']>();
  const patch = vi.fn<ForecastParametersPort['patch']>();
  let store: ForecastParametersStore;

  beforeEach(async () => {
    get.mockReset().mockResolvedValue(settings);
    patch.mockReset().mockImplementation(async (_id, changes) => ({
      values: { ...settings.values, ...changes.values },
      textMode: changes.textMode ?? 'words',
    }));
    configureStores([ForecastParametersStore, portOf(ForecastParametersPort, { get, patch })]);
    store = TestBed.inject(ForecastParametersStore);
    await store.load(PROJECT_ID);
  });

  it('shows the parameters in groups with their limits', () => {
    expect(store.mainRows().map((row) => row.key)).toEqual([
      'alphaText',
      'alphaLabels',
      'alphaArea',
      'nMin',
    ]);
    expect(store.advancedRows().map((row) => row.key)).toEqual(['seed']);
    expect(store.rows().find((row) => row.key === 'nMin')?.bounds?.max).toBe(50);
    expect(store.weightSum()).toBeCloseTo(1);
    expect(patch).not.toHaveBeenCalled();
  });

  it('saves only what changed', async () => {
    store.setValue('nMin', 7);
    expect(store.dirty()).toBe(true);

    await store.save();

    expect(patch).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, {
      values: { nMin: 7 },
      textMode: null,
    });
    expect(store.dirty()).toBe(false);
    expect(store.savedOnce()).toBe(true);
  });

  it('sends nothing without a change', async () => {
    await expect(store.save()).resolves.toMatchObject({ ok: false });
    expect(patch).not.toHaveBeenCalled();
  });

  it('goes back to a default and to the saved values', () => {
    store.setValue('nMin', 7);
    expect(store.rows().find((row) => row.key === 'nMin')?.changedFromDefault).toBe(true);

    store.resetKey('nMin');
    expect(store.dirty()).toBe(false);
    store.setValue('seed', 2);
    store.reset();
    expect(store.dirty()).toBe(false);
  });

  it('puts server errors beside the parameter and the others above', async () => {
    patch.mockRejectedValue(
      new AppError({
        status: 400,
        code: 'validation.failed',
        fieldErrors: { nMin: ['out_of_range'], body: ['unknown'] },
      }),
    );
    store.setValue('nMin', 99);

    await store.save();

    expect(store.rows().find((row) => row.key === 'nMin')?.errors).toEqual(['out_of_range']);
    expect(store.generalCodes()).toEqual(['unknown']);
    expect(store.dirty()).toBe(true);
  });

  it('reads the values again after a concurrent change', async () => {
    patch.mockRejectedValue(new AppError({ status: 409, code: 'common.concurrency_conflict' }));
    store.setValue('nMin', 7);

    await store.save();

    expect(get).toHaveBeenCalledTimes(2);
    expect(store.dirty()).toBe(false);
    expect(store.saveError()?.code).toBe('common.concurrency_conflict');
  });

  it('switches the text mode and reads the state of the index', async () => {
    get.mockResolvedValue({
      ...settings,
      textIndex: { mode: 'claude', extracted: 3, eligible: 10 },
    });

    await expect(store.setTextMode('claude')).resolves.toMatchObject({ ok: true });

    expect(store.textMode()).toBe('claude');
    expect(store.textIndex()?.extracted).toBe(3);
  });

  it('keeps the mode when the server refuses it', async () => {
    patch.mockRejectedValue(new AppError({ status: 409, code: 'project.text_mode_unavailable' }));

    await store.setTextMode('claude');

    expect(store.textMode()).toBe('words');
    expect(store.modeError()?.code).toBe('project.text_mode_unavailable');
  });
});

describe('[UC-08] AuditStore: the journal', () => {
  const list = vi.fn<AuditPort['list']>();
  let store: AuditStore;

  beforeEach(async () => {
    list.mockReset().mockImplementation(async (_p, _f, page, pageSize) => ({
      items: [],
      page,
      pageSize,
      totalCount: 45,
    }));
    configureStores([AuditStore, portOf(AuditPort, { list })]);
    store = TestBed.inject(AuditStore);
    await store.open(PROJECT_ID);
  });

  it('opens the first page without filters', () => {
    expect(list).toHaveBeenCalledWith(PROJECT_ID, NO_AUDIT_FILTERS, 1, AUDIT_PAGE_SIZE);
    expect(store.pageCount()).toBe(3);
    expect(store.empty()).toBe(false);
  });

  it('moves between existing pages only', async () => {
    await store.goToPage(3);
    await store.goToPage(4);
    await store.goToPage(0);

    expect(list).toHaveBeenCalledTimes(2);
    expect(store.pageNumber()).toBe(3);
  });

  it('starts from the first page when the filters change', async () => {
    await store.goToPage(2);

    await store.setFilters({ ...NO_AUDIT_FILTERS, action: 'member.added' });

    expect(list.mock.calls.at(-1)?.[2]).toBe(1);
  });

  it('retries the current page after a failure', async () => {
    list.mockRejectedValueOnce(serverError());
    await store.goToPage(2);
    expect(store.status()).toBe('error');

    await store.retry();

    expect(store.status()).toBe('ready');
  });
});

describe('[UC-08] ProjectAdminStore: deleting a project', () => {
  const remove = vi.fn<ProjectAdminPort['remove']>();
  let auth: FakeAuthPort;
  let storage: MemoryActiveProjectStorage;
  let store: ProjectAdminStore;

  beforeEach(async () => {
    remove.mockReset().mockResolvedValue(undefined);
    storage = new MemoryActiveProjectStorage(PROJECT_ID);
    auth = configureStores([
      ProjectAdminStore,
      { provide: ActiveProjectStoragePort, useValue: storage },
      portOf(ProjectsPort, { get: async () => ({ id: PROJECT_ID }) as Project }),
      portOf(ProjectAdminPort, { remove }),
    ]);
    await signIn();
    store = TestBed.inject(ProjectAdminStore);
    await store.load(PROJECT_ID);
  });

  it('moves the user to another project after the deletion', async () => {
    auth.me = { ...ME_LEAD, memberships: [ME_LEAD.memberships[1]] };

    await expect(store.remove(PROJECT_ID, 'DEMO')).resolves.toMatchObject({ ok: true });

    expect(remove).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'DEMO');
    expect(TestBed.inject(ProjectContextStore).activeProjectId()).toBe(OTHER_PROJECT_ID);
    expect(storage.value).toBe(OTHER_PROJECT_ID);
  });

  it('drops the project even when the memberships cannot be reloaded', async () => {
    auth.profileFailure = serverError();

    await store.remove(PROJECT_ID, 'DEMO');

    expect(TestBed.inject(ProjectContextStore).activeProjectId()).toBe(OTHER_PROJECT_ID);
  });

  it('changes nothing when the deletion is refused', async () => {
    remove.mockRejectedValue(new AppError({ status: 409, code: 'sync.already_running' }));

    await expect(store.remove(PROJECT_ID, 'DEMO')).resolves.toMatchObject({ ok: false });

    expect(store.project()).not.toBeNull();
    expect(store.removing()).toBe(false);
  });
});
