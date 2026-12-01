import { HttpTestingController } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Json,
  connectionDto,
  listItemDto,
  pageDto,
  projectDto,
  syncRunDto,
  syncScheduleDto,
} from '../../../../testing/fixtures/dto';
import {
  bodyOf,
  configureHttp,
  expectRequest,
  reply,
  replyProblem,
} from '../../../../testing/http-kit';
import { errorMappingInterceptor } from '../../http/error.interceptor';
import { provideApiBaseUrl } from '../api-base-url';
import {
  AuditClient,
  AuthClient,
  ConnectionsClient,
  MeAccuracyClient,
  MeClient,
  MeTrackerLinksClient,
  MembersClient,
  MetaClient,
  ProjectAnalyticsClient,
  ProjectDataClient,
  ProjectOverviewClient,
  ProjectTrackerLinksClient,
  ProjectsClient,
} from '../generated/api';
import { AccuracyAdapter } from './accuracy.adapter';
import { AuditAdapter } from './audit.adapter';
import { AuthAdapter } from './auth.adapter';
import { CalibrationAdapter } from './calibration.adapter';
import { ConnectionsAdapter } from './connections.adapter';
import { DataQualityAdapter } from './data-quality.adapter';
import { EstimationAnalyticsAdapter } from './estimation-analytics.adapter';
import { ForecastParametersAdapter } from './forecast-parameters.adapter';
import { MembersAdapter } from './members.adapter';
import { MetaAdapter } from './meta.adapter';
import { OverviewAdapter } from './overview.adapter';
import { ProjectAdminAdapter } from './project-admin.adapter';
import { ProjectWorkdayAdapter } from './project-workday.adapter';
import { ProjectsAdapter } from './projects.adapter';
import { SyncScheduleAdapter } from './sync-schedule.adapter';
import { SyncAdapter } from './sync.adapter';
import { TeamReviewAdapter } from './team-review.adapter';
import { TrackerLinksAdminAdapter } from './tracker-links-admin.adapter';
import { TrackerLinksAdapter } from './tracker-links.adapter';
import { TrustAdapter } from './trust.adapter';

const PROJECT = '/api/v1/projects/p-1';
const user = { id: 'u-1', displayName: 'Lead' };

describe('adapters of accounts, projects and analytics', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureHttp(
      [errorMappingInterceptor],
      [
        provideApiBaseUrl(),
        AuditClient,
        AuthClient,
        ConnectionsClient,
        MeAccuracyClient,
        MeClient,
        MeTrackerLinksClient,
        MembersClient,
        MetaClient,
        ProjectAnalyticsClient,
        ProjectDataClient,
        ProjectOverviewClient,
        ProjectTrackerLinksClient,
        ProjectsClient,
        AccuracyAdapter,
        AuditAdapter,
        AuthAdapter,
        CalibrationAdapter,
        ConnectionsAdapter,
        DataQualityAdapter,
        EstimationAnalyticsAdapter,
        ForecastParametersAdapter,
        MembersAdapter,
        MetaAdapter,
        OverviewAdapter,
        ProjectAdminAdapter,
        ProjectWorkdayAdapter,
        ProjectsAdapter,
        SyncScheduleAdapter,
        SyncAdapter,
        TeamReviewAdapter,
        TrackerLinksAdminAdapter,
        TrackerLinksAdapter,
        TrustAdapter,
      ],
    );
  });

  afterEach(() => http.verify());

  const adapter = <T>(type: Type<T>): T => TestBed.inject(type);

  describe('[UC-08] AuthAdapter', () => {
    const session = { accessToken: 'token', user };

    it('signs in with the credentials in the body only', async () => {
      const result = adapter(AuthAdapter).login({ email: 'a@example.test', password: 'pw' });

      const request = await expectRequest(http, 'POST', '/api/v1/auth/login');
      expect(request.request.url).not.toContain('example');
      expect(bodyOf(request)).toEqual({ email: 'a@example.test', password: 'pw' });
      reply(request, session);

      await expect(result).resolves.toEqual({ accessToken: 'token', user });
    });

    it('registers, refreshes and signs out', async () => {
      const auth = adapter(AuthAdapter);

      const registered = auth.register({
        email: 'a@example.test',
        password: 'pw',
        displayName: 'Lead',
      });
      reply(await expectRequest(http, 'POST', '/api/v1/auth/register'), session, 201);
      await expect(registered).resolves.toMatchObject({ accessToken: 'token' });

      const refreshed = auth.refresh();
      reply(await expectRequest(http, 'POST', '/api/v1/auth/refresh'), session);
      await expect(refreshed).resolves.toMatchObject({ accessToken: 'token' });

      const loggedOut = auth.logout();
      reply(await expectRequest(http, 'POST', '/api/v1/auth/logout'), null, 204);
      await expect(loggedOut).resolves.toBeUndefined();
    });

    it('gives an unknown role the least privilege', async () => {
      const me = adapter(AuthAdapter).getMe();

      reply(await expectRequest(http, 'GET', '/api/v1/me'), {
        ...user,
        memberships: [{ projectId: 'p-1', projectName: 'Demo', role: 'superuser' }],
      });

      await expect(me).resolves.toMatchObject({ memberships: [{ role: 'developer' }] });
    });

    it('reports a refused refresh', async () => {
      const result = adapter(AuthAdapter).refresh();

      replyProblem(await expectRequest(http, 'POST', '/api/v1/auth/refresh'), 401, {
        code: 'auth.invalid_refresh_token',
      });

      await expect(result).rejects.toMatchObject({ status: 401 });
    });

    it('reads the metadata of the service', async () => {
      const meta = adapter(MetaAdapter).getMeta();

      reply(await expectRequest(http, 'GET', '/api/v1/meta'), {
        engine: 'cluster',
        registrationEnabled: false,
        trackers: [{ type: 'fake', available: true }],
      });

      await expect(meta).resolves.toEqual({
        engine: 'cluster',
        registrationEnabled: false,
        trackers: [{ type: 'fake', available: true }],
      });
    });
  });

  describe('[UC-01] connections and projects', () => {
    it('creates a connection with the secret in the body and drops it from the answer', async () => {
      const created = adapter(ConnectionsAdapter).create({
        trackerType: 'jira',
        displayName: 'Team',
        baseUrl: 'https://team.atlassian.net',
        authMode: 'apiToken',
        credentials: { email: 'a@example.test', token: 'secret-value' },
      });

      const request = await expectRequest(http, 'POST', '/api/v1/connections');
      expect(request.request.url).not.toContain('secret-value');
      expect(bodyOf(request)).toMatchObject({
        credentials: { email: 'a@example.test', token: 'secret-value' },
      });
      reply(request, connectionDto({ token: 'secret-value' }), 201);

      expect(JSON.stringify(await created)).not.toContain('secret-value');
    });

    it('changes, tests, lists and removes a connection', async () => {
      const connections = adapter(ConnectionsAdapter);
      const base = '/api/v1/connections';

      const list = connections.list();
      reply(await expectRequest(http, 'GET', base), [connectionDto()]);
      await expect(list).resolves.toMatchObject([{ id: 'c-1', lastCheckedAt: null }]);

      const replaced = connections.replaceCredentials('c-1', { email: 'e', token: 't' });
      const put = await expectRequest(http, 'PUT', `${base}/c-1/credentials`);
      expect(bodyOf(put)).toEqual({ credentials: { email: 'e', token: 't' } });
      reply(put, connectionDto());
      await replaced;

      const allowed = connections.setIssueCreation('c-1', true);
      const settings = await expectRequest(http, 'PUT', `${base}/c-1/settings`);
      expect(bodyOf(settings)).toEqual({ allowIssueCreation: true });
      reply(settings, connectionDto({ allowIssueCreation: true }));
      await expect(allowed).resolves.toMatchObject({ allowIssueCreation: true });

      const tested = connections.test('c-1');
      reply(await expectRequest(http, 'POST', `${base}/c-1/test`), {
        ok: false,
        status: 'invalid',
        checkedAt: '2026-11-01T00:00:00Z',
        errorCode: 'tracker.credentials_rejected',
      });
      await expect(tested).resolves.toMatchObject({
        ok: false,
        errorCode: 'tracker.credentials_rejected',
      });

      const projects = connections.listTrackerProjects('c-1');
      reply(await expectRequest(http, 'GET', `${base}/c-1/projects`), [
        { externalId: '10', key: 'DEMO', name: 'Demo', alreadyLinked: false },
      ]);
      await expect(projects).resolves.toHaveLength(1);

      const removed = connections.remove('c-1');
      reply(await expectRequest(http, 'DELETE', `${base}/c-1`), null, 204);
      await removed;
    });

    it('creates a project from a tracker project and reads its working day', async () => {
      const created = adapter(ProjectsAdapter).create('c-1', '10');
      const request = await expectRequest(http, 'POST', '/api/v1/projects');
      expect(bodyOf(request)).toEqual({ connectionId: 'c-1', externalProjectId: '10' });
      reply(request, projectDto(), 201);
      await expect(created).resolves.toMatchObject({ externalKey: 'DEMO' });

      const minutes = adapter(ProjectWorkdayAdapter).getWorkdayMinutes('p-1');
      reply(await expectRequest(http, 'GET', PROJECT), projectDto({ workDayMinutes: 360 }));
      await expect(minutes).resolves.toBe(360);

      const project = adapter(ProjectsAdapter).get('p-1');
      reply(
        await expectRequest(http, 'GET', PROJECT),
        projectDto({ readiness: { level: 'purple', eligibleCount: 1, nMin: 5 } }),
      );
      await expect(project).rejects.toMatchObject({ code: 'client.unexpected' });
    });

    it('starts an import, lists the runs and reads the data quality', async () => {
      const sync = adapter(SyncAdapter);

      const started = sync.start('p-1', 'incremental');
      const start = await expectRequest(http, 'POST', `${PROJECT}/sync`);
      expect(bodyOf(start)).toEqual({ kind: 'incremental' });
      reply(start, { syncRunId: 'run-2' }, 202);
      await expect(started).resolves.toBe('run-2');

      const runs = sync.listRuns('p-1');
      reply(
        await expectRequest(http, 'GET', `${PROJECT}/sync-runs`),
        pageDto([syncRunDto({ requestedBy: 'robot', errorCode: '' })]),
      );
      await expect(runs).resolves.toMatchObject([{ requestedBy: 'user', errorCode: null }]);

      const quality = adapter(DataQualityAdapter).get('p-1');
      reply(await expectRequest(http, 'GET', `${PROJECT}/data-quality`), {
        completedCount: 10,
        eligibleCount: 8,
        ineligible: [{ reason: 'noTarget', count: 2 }],
        targetSources: [{ source: 'worklog', completedCount: 10, eligibleCount: 8 }],
        staleIssueCount: 0,
        readiness: { level: 'yellow', eligibleCount: 8, nMin: 5 },
      });
      await expect(quality).resolves.toMatchObject({ readiness: { level: 'yellow' } });
    });
  });

  describe('[UC-09] settings of a project', () => {
    it('reads and saves the schedule of imports', async () => {
      const schedules = adapter(SyncScheduleAdapter);

      const read = schedules.get('p-1');
      reply(await expectRequest(http, 'GET', `${PROJECT}/sync-schedule`), syncScheduleDto());
      await expect(read).resolves.toMatchObject({ mode: 'daily', suspension: null });

      const saved = schedules.update('p-1', 'hourly');
      const put = await expectRequest(http, 'PUT', `${PROJECT}/sync-schedule`);
      expect(bodyOf(put)).toEqual({ autoSyncMode: 'hourly' });
      reply(
        put,
        syncScheduleDto({
          autoSyncMode: 'hourly',
          nextRunAt: null,
          suspensionReason: 'credentialsRejected',
        }),
      );
      await expect(saved).resolves.toMatchObject({
        nextRunAt: null,
        suspension: 'credentialsRejected',
      });
    });

    it('reads the parameters and sends only the changes', async () => {
      const parameters = adapter(ForecastParametersAdapter);
      const url = `${PROJECT}/forecast-parameters`;

      const read = parameters.get('p-1');
      reply(await expectRequest(http, 'GET', url), {
        engine: 'cluster',
        parameters: { nMin: 5 },
        defaults: { nMin: 5 },
        bounds: { nMin: { min: 1, max: 50, minExclusive: false, maxExclusive: false } },
        textMode: 'words',
        defaultTextMode: 'words',
        availableTextModes: ['words', 'gpt'],
        textIndex: { mode: 'words', extracted: 0, eligible: 0 },
      });
      await expect(read).resolves.toMatchObject({
        values: { nMin: 5 },
        availableTextModes: ['words'],
      });

      const saved = parameters.patch('p-1', { values: { nMin: 7 }, textMode: 'claude' });
      const patch = await expectRequest(http, 'PATCH', url);
      expect(bodyOf(patch)).toEqual({ nMin: 7, textMode: 'claude' });
      reply(patch, { nMin: 7, textMode: 'claude' });
      await expect(saved).resolves.toEqual({ values: { nMin: 7 }, textMode: 'claude' });
    });

    it('does not send a text mode that did not change', async () => {
      void adapter(ForecastParametersAdapter)
        .patch('p-1', { values: { sMin: 0.3 }, textMode: null })
        .catch(() => undefined);

      const patch = await expectRequest(http, 'PATCH', `${PROJECT}/forecast-parameters`);
      expect(bodyOf(patch)).toEqual({ sMin: 0.3 });
      reply(patch, { sMin: 0.3, textMode: 'words' });
    });

    it('[UC-08] manages members', async () => {
      const members = adapter(MembersAdapter);
      const dto: Json = {
        userId: 'u-2',
        displayName: 'Dev',
        email: 'dev@example.test',
        role: 'developer',
        addedAt: '2026-01-01T00:00:00Z',
      };
      const url = `${PROJECT}/members`;

      const list = members.list('p-1');
      reply(await expectRequest(http, 'GET', url), [dto]);
      await expect(list).resolves.toMatchObject([{ userId: 'u-2' }]);

      const added = members.add('p-1', 'dev@example.test', 'developer');
      const add = await expectRequest(http, 'POST', url);
      expect(add.request.url).not.toContain('example');
      expect(bodyOf(add)).toEqual({ email: 'dev@example.test', role: 'developer' });
      reply(add, dto, 201);
      await added;

      const changed = members.changeRole('p-1', 'u-2', 'teamLead');
      const change = await expectRequest(http, 'PUT', `${url}/u-2`);
      expect(bodyOf(change)).toEqual({ role: 'teamLead' });
      reply(change, { ...dto, role: 'teamLead' });
      await expect(changed).resolves.toMatchObject({ role: 'teamLead' });

      const removed = members.remove('p-1', 'u-2');
      replyProblem(await expectRequest(http, 'DELETE', `${url}/u-2`), 409, {
        code: 'member.last_team_lead',
      });
      await expect(removed).rejects.toMatchObject({ code: 'member.last_team_lead' });
    });

    it('[UC-08] deletes a project with the key in the body only', async () => {
      const removed = adapter(ProjectAdminAdapter).remove('p-1', 'DEMO');

      const request = await expectRequest(http, 'DELETE', PROJECT);
      expect(request.request.url).not.toContain('DEMO');
      expect(bodyOf(request)).toEqual({ confirmKey: 'DEMO' });
      reply(request, null, 204);

      await removed;
    });

    it('[UC-08] reads the journal with the filters', async () => {
      const page = adapter(AuditAdapter).list(
        'p-1',
        { action: 'member.added', fromDate: '2026-11-01', toDate: null },
        1,
        20,
      );

      const request = await expectRequest(http, 'GET', `${PROJECT}/audit`);
      expect(request.request.url).toContain('action=member.added');
      expect(request.request.url).toContain('from=');
      expect(request.request.url).not.toContain('to=');
      reply(
        request,
        pageDto([
          {
            id: 1,
            at: '2026-11-02T00:00:00Z',
            action: 'member.added',
            targetType: 'user',
            actor: null,
            details: ['not', 'an', 'object'],
          },
        ]),
      );

      await expect(page).resolves.toMatchObject({ items: [{ actor: null, details: null }] });
    });

    it('[UC-08] lists and revokes confirmed accounts of members by id only', async () => {
      const links = adapter(TrackerLinksAdminAdapter);

      const list = links.list('p-1');
      reply(await expectRequest(http, 'GET', `${PROJECT}/tracker-links`), [
        { userId: 'u-2', externalAccountId: 'acc-1' },
      ]);
      await expect(list).resolves.toEqual(['u-2']);

      const revoked = links.revoke('p-1', 'u-2');
      reply(await expectRequest(http, 'DELETE', `${PROJECT}/tracker-links/u-2`), null, 204);
      await revoked;
    });
  });

  describe('[UC-05] own tracker account and accuracy', () => {
    const LINK = '/api/v1/me/tracker-links/p-1';

    it('reads, searches, claims and revokes', async () => {
      const links = adapter(TrackerLinksAdapter);

      const status = links.getStatus('p-1');
      reply(await expectRequest(http, 'GET', LINK), { linked: false });
      await expect(status).resolves.toEqual({ linked: false });

      const found = links.searchCandidates('p-1', 'abc');
      const search = await expectRequest(http, 'GET', `${LINK}/candidates`);
      expect(search.request.url).toContain('q=abc');
      reply(search, [{ externalAccountId: 'acc-1', displayName: 'Me' }]);
      await expect(found).resolves.toEqual([{ id: 'acc-1', displayName: 'Me' }]);

      const claimed = links.claim('p-1', 'acc-1');
      const put = await expectRequest(http, 'PUT', LINK);
      expect(bodyOf(put)).toEqual({ externalAccountId: 'acc-1' });
      reply(put, { linked: true });
      await expect(claimed).resolves.toEqual({ linked: true });

      const revoked = links.revoke('p-1');
      reply(await expectRequest(http, 'DELETE', LINK), null, 204);
      await revoked;
    });

    it('asks for the accuracy of the signed-in user only: the project is the one argument', async () => {
      void adapter(AccuracyAdapter)
        .getMine('p-1')
        .catch(() => undefined);

      const request = await expectRequest(http, 'GET', '/api/v1/me/accuracy');

      const query = new URL(request.request.url, 'http://localhost').searchParams;
      expect([...query.keys()]).toEqual(['projectId']);
      replyProblem(request, 404, { code: 'project.not_found' });
    });
  });

  describe('analytics', () => {
    const figures = {
      forecastCount: null,
      authorCount: null,
      withinRangeShare: null,
      medianActualToP50: null,
    };

    it('[UC-07] drops the numbers of a hidden month', async () => {
      const trust = adapter(TrustAdapter).get('p-1', 6);

      const request = await expectRequest(http, 'GET', `${PROJECT}/trust`);
      expect(request.request.url).toContain('months=6');
      reply(request, {
        nominalCoverage: 0.7,
        windowMonths: 6,
        overall: { ...figures, hidden: false },
        months: [
          { month: '2026-09', hidden: true, forecastCount: 2, withinRangeShare: 1 },
          { month: '2026-10', ...figures, forecastCount: 0, hidden: false },
        ],
        overallExcludesHiddenGroups: true,
        hiddenGroupCount: 1,
        historicalCoverage: {
          status: 'insufficientData',
          sampleSize: 3,
          evaluated: 3,
          refused: 0,
          coverage: null,
          nominal: 0.7,
        },
      });

      const report = await trust;
      expect(report.overall).toBeNull();
      expect(report.groups[0]).toEqual({ key: '2026-09', hidden: true });
      expect(report.groups[1]).toMatchObject({ forecastCount: 0, withinRangeShare: null });
      expect(report.hiddenGroupCount).toBe(1);
    });

    it('[UC-06] reads the estimation of the team without inventing a total', async () => {
      const estimation = adapter(EstimationAnalyticsAdapter).get('p-1', 'component');

      const request = await expectRequest(http, 'GET', `${PROJECT}/analytics/estimation`);
      expect(request.request.url).toContain('groupBy=component');
      reply(request, {
        groupBy: 'component',
        factor: 1.5,
        groups: [
          { value: 'API', hidden: true, issueCount: 3 },
          {
            value: 'UI',
            hidden: false,
            issueCount: 12,
            personCount: 4,
            medianActualToEstimate: 1.1,
            withinFactorShare: 0.5,
            overrunShare: 0.6,
            systematicUnderestimation: true,
          },
        ],
        systematicUnderestimation: null,
      });

      const report = await estimation;
      expect(report.groups[0]).toEqual({ key: 'API', hidden: true });
      expect(report.systematicUnderestimation).toBeNull();
    });

    it('[UC-07] keeps no numbers on a calibration page that is not ok', async () => {
      const calibration = adapter(CalibrationAdapter).getCalibration('p-1');

      reply(await expectRequest(http, 'GET', `${PROJECT}/analytics/calibration`), {
        status: 'hidden',
        nominalCoverage: 0.7,
        forecastCount: 4,
        buckets: [{ from: null, to: 1, count: 4 }],
        excludesHiddenGroups: false,
        hiddenMonthCount: 0,
      });

      await expect(calibration).resolves.toMatchObject({ figures: null, buckets: [] });
    });

    it('[UC-07] reads the accuracy by type', async () => {
      const byType = adapter(CalibrationAdapter).getByType('p-1');

      reply(await expectRequest(http, 'GET', `${PROJECT}/analytics/by-type`), {
        status: 'ok',
        nominalCoverage: 0.7,
        types: [{ type: 'Bug', hidden: true }],
        excludesHiddenMonths: false,
        hiddenMonthCount: 0,
      });

      await expect(byType).resolves.toMatchObject({ types: [{ key: 'Bug', hidden: true }] });
    });

    it('[UC-06] reads the data coverage and the comparison with people', async () => {
      const review = adapter(TeamReviewAdapter);

      const coverage = review.getDataCoverage('p-1');
      reply(await expectRequest(http, 'GET', `${PROJECT}/analytics/data-coverage`), {
        status: 'ok',
        types: [
          {
            type: 'Story',
            eligibleCount: 30,
            time: { hidden: true, medianMinutes: 100 },
            forecasts: { hidden: false, forecastCount: null, refusedShare: null },
          },
        ],
      });
      await expect(coverage).resolves.toMatchObject({
        types: [{ time: { kind: 'hidden' }, refusals: { kind: 'none' } }],
      });

      const versus = review.getSystemVsHuman('p-1');
      reply(await expectRequest(http, 'GET', `${PROJECT}/analytics/system-vs-human`), {
        status: 'insufficientData',
        sampleSize: 5,
        n: 0,
        refused: 5,
        systemMedianRelativeError: 0.1,
      });
      await expect(versus).resolves.toEqual({
        status: 'insufficientData',
        counts: { sampleSize: 5, compared: 0, refused: 5 },
        figures: null,
      });
    });

    it('reads the overview of a project', async () => {
      const overview = adapter(OverviewAdapter).get('p-1');

      reply(await expectRequest(http, 'GET', `${PROJECT}/overview`), {
        projectId: 'p-1',
        data: { readiness: { level: 'green', eligibleCount: 10, nMin: 5 }, sufficient: true },
        sync: syncScheduleDto(),
        forecasts: {
          total: 1,
          withFact: 0,
          withinRange: 0,
          waitingForFact: 0,
          recent: [listItemDto()],
        },
        sprintPlans: { count: 0, latest: null },
        coverage: null,
      });

      await expect(overview).resolves.toMatchObject({
        sprintPlans: { latest: null },
        coverage: null,
        forecasts: { recent: [{ id: 'f-1' }] },
      });
    });
  });
});
