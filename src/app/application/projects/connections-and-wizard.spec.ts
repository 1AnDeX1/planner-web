import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { Connection, NewConnection } from '../../domain/projects/connection';
import { Project } from '../../domain/projects/project';
import { SyncRun } from '../../domain/projects/sync';
import { ME_LEAD } from '../../../testing/fixtures/auth';
import {
  MemoryActiveProjectStorage,
  configureStores,
  portOf,
  signIn,
} from '../../../testing/store-kit';
import { ActiveProjectStoragePort } from './active-project-storage.port';
import { ConnectionsPort } from './connections.port';
import { ConnectionsStore } from './connections.store';
import { DataQualityPort } from './data-quality.port';
import { DataQualityStore } from './data-quality.store';
import { ProjectContextStore } from './project-context.store';
import { ProjectWizardStore } from './project-wizard.store';
import { ProjectsPort } from './projects.port';
import { SyncPort } from './sync.port';
import { SyncStore } from './sync.store';

const connection = (id: string): Connection => ({
  id,
  trackerType: 'fake',
  displayName: 'Demo tracker',
  baseUrl: 'https://demo.fake.local',
  authMode: 'none',
  status: 'active',
  hasCredentials: false,
  lastCheckedAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  allowIssueCreation: false,
  canCreateIssues: true,
});
const trackerProject = { externalId: '10', key: 'SMALL', name: 'Small', alreadyLinked: false };
const newConnection: NewConnection = {
  trackerType: 'jira',
  displayName: 'Team',
  baseUrl: 'https://team.atlassian.net',
  authMode: 'apiToken',
  credentials: { email: 'a@example.test', token: 'very-secret-token' },
};
const serverError = () => new AppError({ status: 500, code: 'http.500' });

function connectionsPort() {
  return {
    list: vi.fn<ConnectionsPort['list']>(async () => [connection('c-1')]),
    create: vi.fn<ConnectionsPort['create']>(async () => connection('c-2')),
    replaceCredentials: vi.fn<ConnectionsPort['replaceCredentials']>(async (id) => connection(id)),
    remove: vi.fn<ConnectionsPort['remove']>(async () => undefined),
    setIssueCreation: vi.fn<ConnectionsPort['setIssueCreation']>(async (id, allow) => ({
      ...connection(id),
      allowIssueCreation: allow,
    })),
    test: vi.fn<ConnectionsPort['test']>(async () => ({
      ok: true,
      status: 'active' as const,
      checkedAt: new Date('2026-11-01T00:00:00Z'),
      errorCode: null,
    })),
    listTrackerProjects: vi.fn<ConnectionsPort['listTrackerProjects']>(async () => [
      trackerProject,
    ]),
  };
}

describe('[UC-01] ConnectionsStore', () => {
  let port: ReturnType<typeof connectionsPort>;
  let store: ConnectionsStore;

  beforeEach(async () => {
    port = connectionsPort();
    configureStores([ConnectionsStore, portOf(ConnectionsPort, port)]);
    store = TestBed.inject(ConnectionsStore);
    await store.load();
  });

  it('loads the own connections', () => {
    expect(store.status()).toBe('ready');
    expect(store.find('c-1')?.displayName).toBe('Demo tracker');
    expect(store.find('none')).toBeNull();
  });

  it('adds a created connection and keeps no part of the secret', async () => {
    const outcome = await store.create(newConnection);

    expect(outcome.ok).toBe(true);
    expect(store.connections()).toHaveLength(2);
    const state = JSON.stringify([store.connections(), store.lastTest().size, store.error()]);
    expect(state).not.toContain('very-secret-token');
    expect(JSON.stringify({ ...localStorage })).not.toContain('very-secret-token');
  });

  it('returns a refused creation and adds nothing', async () => {
    port.create.mockRejectedValue(
      new AppError({ status: 400, code: 'tracker.credentials_rejected' }),
    );

    const outcome = await store.create(newConnection);

    expect(outcome).toMatchObject({ ok: false });
    expect(store.connections()).toHaveLength(1);
    expect(store.saving()).toBe(false);
  });

  it('records a check of a connection and updates its status', async () => {
    port.test.mockResolvedValue({
      ok: false,
      status: 'invalid',
      checkedAt: null,
      errorCode: 'tracker.credentials_rejected',
    });

    await store.test('c-1');

    expect(store.lastTest().get('c-1')?.errorCode).toBe('tracker.credentials_rejected');
    expect(store.find('c-1')?.status).toBe('invalid');
    expect(store.busyId()).toBeNull();
  });

  it('records a check that could not be made with its own code', async () => {
    port.test.mockRejectedValue(new AppError({ status: 0, code: 'network.unavailable' }));

    await expect(store.test('c-1')).resolves.toMatchObject({
      ok: false,
      errorCode: 'network.unavailable',
    });
  });

  it('forgets the last check when the credentials are replaced', async () => {
    await store.test('c-1');

    await store.replaceCredentials('c-1', { email: 'e', token: 't' });

    expect(store.lastTest().has('c-1')).toBe(false);
  });

  it('changes the permission to create issues', async () => {
    await store.setIssueCreation('c-1', true);

    expect(store.find('c-1')?.allowIssueCreation).toBe(true);
  });

  it('keeps a connection that is in use', async () => {
    port.remove.mockRejectedValue(new AppError({ status: 409, code: 'connection.in_use' }));

    await expect(store.remove('c-1')).resolves.toMatchObject({ ok: false });
    expect(store.connections()).toHaveLength(1);

    port.remove.mockResolvedValue(undefined);
    await store.remove('c-1');
    expect(store.connections()).toEqual([]);
  });

  it('keeps a failure of reading the tracker projects', async () => {
    port.listTrackerProjects.mockRejectedValue(serverError());

    await store.loadTrackerProjects('c-1');

    expect(store.projectsStatus()).toBe('error');
    expect(store.trackerProjects()).toEqual([]);
  });

  it('forgets the connections when the user signs out', async () => {
    const session = await signIn();
    TestBed.tick();

    await session.logout();
    TestBed.tick();

    expect(store.connections()).toEqual([]);
    expect(store.status()).toBe('idle');
  });
});

describe('[UC-01] ProjectWizardStore: connecting a project', () => {
  const project: Project = {
    id: 'project-new',
    connectionId: 'c-1',
    name: 'Small',
    externalKey: 'SMALL',
    trackerType: 'fake',
    workDayMinutes: 480,
    readiness: { level: 'green', eligibleCount: 10, nMin: 5 },
  };
  let port: ReturnType<typeof connectionsPort>;
  const create = vi.fn<ProjectsPort['create']>();
  const listRuns = vi.fn<SyncPort['listRuns']>();
  const quality = vi.fn<DataQualityPort['get']>();
  let wizard: ProjectWizardStore;

  beforeEach(async () => {
    port = connectionsPort();
    create.mockReset().mockResolvedValue(project);
    listRuns.mockReset().mockResolvedValue([]);
    quality.mockReset();
    const auth = configureStores([
      ProjectWizardStore,
      ConnectionsStore,
      SyncStore,
      DataQualityStore,
      { provide: ActiveProjectStoragePort, useValue: new MemoryActiveProjectStorage() },
      portOf(ConnectionsPort, port),
      portOf(ProjectsPort, { create }),
      portOf(SyncPort, { listRuns }),
      portOf(DataQualityPort, { get: quality }),
    ]);
    await signIn();
    auth.me = {
      ...ME_LEAD,
      memberships: [
        ...ME_LEAD.memberships,
        { projectId: project.id, projectName: 'Small', role: 'teamLead' },
      ],
    };
    wizard = TestBed.inject(ProjectWizardStore);
  });

  const toProjectStep = async () => {
    wizard.chooseType('fake');
    wizard.next();
    wizard.useConnection('c-1');
    await wizard.verifyConnection();
    wizard.next();
    wizard.chooseTrackerProject(trackerProject);
    wizard.next();
  };

  it('does not move on before the step is done', () => {
    wizard.next();

    expect(wizard.step()).toBe('type');
    expect(wizard.canAdvance()).toBe(false);
  });

  it('opens the next step only after a successful check of the connection', async () => {
    wizard.chooseType('fake');
    wizard.next();
    wizard.useConnection('c-1');
    port.test.mockResolvedValueOnce({
      ok: false,
      status: 'invalid',
      checkedAt: null,
      errorCode: 'tracker.unavailable',
    });

    await wizard.verifyConnection();
    expect(wizard.verified()).toBe(false);
    await wizard.verifyConnection();

    expect(wizard.verified()).toBe(true);
    wizard.next();
    expect(wizard.step()).toBe('trackerProject');
    expect(port.listTrackerProjects).toHaveBeenCalledExactlyOnceWith('c-1');
  });

  it('drops the later choices when the tracker type changes', async () => {
    await toProjectStep();

    wizard.chooseType('jira');

    expect(wizard.connectionId()).toBeNull();
    expect(wizard.trackerProject()).toBeNull();
    expect(wizard.verified()).toBe(false);
  });

  it('refuses a tracker project that is already connected', () => {
    wizard.chooseTrackerProject({ ...trackerProject, alreadyLinked: true });

    expect(wizard.trackerProject()).toBeNull();
  });

  it('creates the project once and makes it the active one', async () => {
    await toProjectStep();

    const [first, second] = await Promise.all([wizard.createProject(), wizard.createProject()]);
    await wizard.createProject();

    expect(create).toHaveBeenCalledExactlyOnceWith('c-1', '10');
    expect(first).toEqual(second);
    expect(TestBed.inject(ProjectContextStore).activeProjectId()).toBe(project.id);
    expect(wizard.locked()).toBe(true);
    wizard.chooseType('jira');
    expect(wizard.trackerType()).toBe('fake');
  });

  it('keeps the failure of creating and stays unlocked', async () => {
    create.mockRejectedValue(new AppError({ status: 409, code: 'project.already_exists' }));
    await toProjectStep();

    await wizard.createProject();

    expect(wizard.createError()?.code).toBe('project.already_exists');
    expect(wizard.locked()).toBe(false);
    expect(wizard.creating()).toBe(false);
  });

  it('cannot create without a connection and a tracker project', async () => {
    await expect(wizard.createProject()).resolves.toMatchObject({ ok: false });
    expect(create).not.toHaveBeenCalled();
  });

  it('finishes the import step only after a successful full import', async () => {
    await toProjectStep();
    await wizard.createProject();
    listRuns.mockResolvedValue([
      { id: 'r', kind: 'full', status: 'succeeded' } as unknown as SyncRun,
    ]);
    quality.mockResolvedValue({ completedCount: 1 } as never);

    wizard.next();
    expect(wizard.step()).toBe('import');
    await TestBed.inject(SyncStore).refresh();

    expect(wizard.done().import).toBe(true);
    wizard.next();
    expect(wizard.step()).toBe('ready');
    expect(quality).toHaveBeenCalledWith(project.id);
    wizard.back();
    expect(wizard.step()).toBe('import');
  });

  it('opens a step from the header only when the steps before it are done', async () => {
    wizard.goTo('project');
    expect(wizard.step()).toBe('type');

    await toProjectStep();
    wizard.goTo('type');
    expect(wizard.step()).toBe('type');
  });
});
