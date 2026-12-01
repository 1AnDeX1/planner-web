import { formProfile, isTrackerType } from '../projects/connection';
import { DataQuality, ineligibleTotal, reasonKey } from '../projects/data-quality';
import { SyncRun, isActive, isSyncKind, kindForSyncNow } from '../projects/sync';
import { SyncSchedule, isAutoSyncMode, noNextRun } from '../projects/sync-schedule';
import { filterTrackerProjects } from '../projects/tracker-project';
import { isNotImported, ProjectOverview } from '../overview/overview';
import { Membership, hasRole, isTeamLead } from './membership';
import { sanitizeReturnUrl } from './return-url';
import { isProjectRole } from './role';

describe('[UC-08] return URL after signing in', () => {
  it.each(['/', '/forecasts/1?tab=a#fact', '/analytics?tab=trust'])(
    'accepts the internal path %s',
    (url) => {
      expect(sanitizeReturnUrl(url)).toBe(url);
    },
  );

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    'forecasts',
    '/a\nb',
    `/a${String.fromCharCode(127)}`,
    `/${'a'.repeat(2001)}`,
    '',
    null,
    undefined,
  ])('refuses %s', (url) => {
    expect(sanitizeReturnUrl(url)).toBeNull();
  });
});

describe('[UC-08] roles', () => {
  const membership = (role: Membership['role']): Membership => ({
    projectId: 'p',
    projectName: 'Demo',
    role,
  });

  it('lets a team lead do everything a developer can', () => {
    expect(hasRole(membership('teamLead'), 'developer')).toBe(true);
    expect(hasRole(membership('teamLead'), 'teamLead')).toBe(true);
  });

  it('keeps a developer out of the pages of a team lead', () => {
    expect(hasRole(membership('developer'), 'teamLead')).toBe(false);
    expect(hasRole(membership('developer'), 'developer')).toBe(true);
  });

  it('gives nothing without an active project', () => {
    expect(hasRole(null, 'developer')).toBe(false);
    expect(isTeamLead(null)).toBe(false);
  });

  it('knows the two roles of the contract only', () => {
    expect(isProjectRole('teamLead')).toBe(true);
    expect(isProjectRole('admin')).toBe(false);
  });
});

describe('[UC-01] tracker connections and projects', () => {
  it('asks Jira for an e-mail and a token', () => {
    expect(formProfile('jira')).toEqual({
      authMode: 'apiToken',
      needsCredentials: true,
      defaultBaseUrl: '',
    });
  });

  it('asks the demo tracker for no credentials', () => {
    expect(formProfile('fake')).toMatchObject({ authMode: 'none', needsCredentials: false });
  });

  it('knows the trackers of the contract', () => {
    expect(isTrackerType('jira')).toBe(true);
    expect(isTrackerType('trello')).toBe(false);
  });

  it('filters tracker projects by key or name', () => {
    const projects = [
      { externalId: '1', key: 'DEMO', name: 'Demo Shop', alreadyLinked: false },
      { externalId: '2', key: 'SMALL', name: 'Small Project', alreadyLinked: true },
    ];

    expect(filterTrackerProjects(projects, ' shop ')).toEqual([projects[0]]);
    expect(filterTrackerProjects(projects, 'small')).toEqual([projects[1]]);
    expect(filterTrackerProjects(projects, '')).toBe(projects);
  });

  it('sums the issues that are not usable', () => {
    const report = {
      ineligible: [
        { reason: 'a', count: 2 },
        { reason: 'b', count: 3 },
      ],
    };

    expect(ineligibleTotal(report as unknown as DataQuality)).toBe(5);
  });

  it('shows a general text for an unknown reason', () => {
    expect(reasonKey('noTarget')).toBe('noTarget');
    expect(reasonKey('somethingNew')).toBe('unknown');
  });
});

describe('[UC-09] imports and their schedule', () => {
  it('asks for the full import until one has succeeded', () => {
    expect(kindForSyncNow(null)).toBe('full');
    expect(kindForSyncNow(new Date())).toBe('incremental');
  });

  it.each([
    ['queued', true],
    ['running', true],
    ['succeeded', false],
    ['failed', false],
    ['cancelled', false],
  ] as const)('treats a run "%s" as active: %s', (status, active) => {
    expect(isActive({ status } as SyncRun)).toBe(active);
  });

  it('checks the words of the contract', () => {
    expect(isSyncKind('recompute')).toBe(true);
    expect(isSyncKind('other')).toBe(false);
    expect(isAutoSyncMode('every6h')).toBe(true);
    expect(isAutoSyncMode('weekly')).toBe(false);
  });

  it.each([
    ['off', null, 'notPlanned'],
    ['daily', null, 'suspended'],
    ['daily', new Date(), null],
  ] as const)('describes the next run of mode "%s"', (mode, nextRunAt, expected) => {
    expect(noNextRun({ mode, nextRunAt } as SyncSchedule)).toBe(expected);
  });

  it('knows that nothing was ever imported', () => {
    const overview = (lastSuccessAt: Date | null) =>
      ({ sync: { lastSuccessAt } }) as ProjectOverview;

    expect(isNotImported(overview(null))).toBe(true);
    expect(isNotImported(overview(new Date()))).toBe(false);
  });
});
