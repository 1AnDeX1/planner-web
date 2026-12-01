import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import {
  forecastDto,
  listItemDto,
  pageDto,
  projectDto,
  sprintPlanDto,
  sprintResultDto,
} from '../../../../testing/fixtures/dto';
import { forecastRequest } from '../../../../testing/fixtures/forecast';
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
  BacklogClient,
  ConnectionsClient,
  ForecastInputOptionsClient,
  ForecastsClient,
  IssuesClient,
  ProjectsClient,
  SprintPlansClient,
} from '../generated/api';
import { BacklogAdapter } from './backlog.adapter';
import { ForecastExportAdapter } from './forecast-export.adapter';
import { ForecastInputOptionsAdapter } from './forecast-input-options.adapter';
import { ForecastsAdapter } from './forecasts.adapter';
import { IssuesAdapter } from './issues.adapter';
import { SprintPlansAdapter } from './sprint-plans.adapter';
import { TrackerIssueAdapter } from './tracker-issue.adapter';

const PROJECT = '/api/v1/projects/p-1';

describe('adapters of forecasts, sprint plans and the tracker', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureHttp(
      [errorMappingInterceptor],
      [
        provideApiBaseUrl(),
        ForecastsClient,
        IssuesClient,
        ProjectsClient,
        ConnectionsClient,
        BacklogClient,
        SprintPlansClient,
        ForecastInputOptionsClient,
        ForecastsAdapter,
        IssuesAdapter,
        TrackerIssueAdapter,
        BacklogAdapter,
        SprintPlansAdapter,
        ForecastExportAdapter,
        ForecastInputOptionsAdapter,
      ],
    );
  });

  afterEach(() => http.verify());

  const adapter = <T>(type: Type<T>): T => TestBed.inject(type);

  describe('[UC-02] ForecastsAdapter', () => {
    it('creates a forecast and leaves absent values out of the body', async () => {
      const created = adapter(ForecastsAdapter).create(
        'p-1',
        forecastRequest({ confidentInTask: true }),
      );

      const request = await expectRequest(http, 'POST', `${PROJECT}/forecasts`);
      expect(bodyOf(request)).toEqual({
        title: 'Add export to CSV',
        issueType: 'Story',
        components: [],
        labels: [],
        confidentInTask: true,
      });
      reply(request, forecastDto(), 201);

      await expect(created).resolves.toMatchObject({ id: 'f-1', status: 'ok' });
    });

    it('reads one forecast', async () => {
      const forecast = adapter(ForecastsAdapter).get('p-1', 'f-1');

      reply(await expectRequest(http, 'GET', `${PROJECT}/forecasts/f-1`), forecastDto());

      await expect(forecast).resolves.toMatchObject({ revision: 2 });
    });

    it('passes the problem of the API on as an AppError', async () => {
      const forecast = adapter(ForecastsAdapter).get('p-1', 'other');

      replyProblem(await expectRequest(http, 'GET', `${PROJECT}/forecasts/other`), 404, {
        code: 'forecast.not_found',
        traceId: 't-1',
      });

      await expect(forecast).rejects.toMatchObject({
        status: 404,
        code: 'forecast.not_found',
        traceId: 't-1',
      });
    });

    it('[UC-03] sends the whole state of the actions to recalculate', async () => {
      const result = adapter(ForecastsAdapter).recalculate('p-1', 'f-1', {
        excluded: [{ issueId: 'a', reason: 'tooOld', note: null }],
        forced: ['b'],
        userEstimateMinutes: 90,
      });

      const request = await expectRequest(http, 'POST', `${PROJECT}/forecasts/f-1/recalculate`);
      expect(bodyOf(request)).toEqual({
        excluded: [{ issueId: 'a', reason: 'tooOld', note: null }],
        forced: ['b'],
        userEstimateMinutes: 90,
      });
      reply(request, forecastDto({ revision: 3 }));

      await expect(result).resolves.toMatchObject({ revision: 3 });
    });

    it('[UC-04] asks for one page of the list', async () => {
      const page = adapter(ForecastsAdapter).list('p-1', 2, 100);

      const request = await expectRequest(http, 'GET', `${PROJECT}/forecasts`);
      expect(request.request.url).toContain('page=2');
      expect(request.request.url).toContain('pageSize=100');
      reply(request, pageDto([listItemDto()], { page: 2, totalCount: 101 }));

      await expect(page).resolves.toMatchObject({ page: 2, totalCount: 101 });
    });

    it('[UC-04] links a forecast to a key and unlinks it', async () => {
      const forecasts = adapter(ForecastsAdapter);
      const linked = forecasts.link('p-1', 'f-1', 'DEMO-5');
      const link = await expectRequest(http, 'PUT', `${PROJECT}/forecasts/f-1/link`);
      expect(bodyOf(link)).toEqual({ issueKey: 'DEMO-5' });
      reply(link, forecastDto({ linkedExternalKey: 'DEMO-5', actualStatus: 'pending' }));
      await expect(linked).resolves.toMatchObject({ link: { issueKey: 'DEMO-5' } });

      const unlinked = forecasts.unlink('p-1', 'f-1');
      reply(await expectRequest(http, 'DELETE', `${PROJECT}/forecasts/f-1/link`), forecastDto());
      await expect(unlinked).resolves.toMatchObject({ link: null });
    });

    it('[UC-02] reads the values the form offers', async () => {
      const options = adapter(ForecastInputOptionsAdapter).get('p-1');

      reply(await expectRequest(http, 'GET', `${PROJECT}/forecast-input-options`), {
        types: [{ name: 'Spike', eligibleCount: 2, forecastable: false }],
        components: [{ name: 'API', count: 3 }],
        labels: [],
      });

      await expect(options).resolves.toEqual({
        types: [{ name: 'Spike', eligibleCount: 2, forecastable: false }],
        components: [{ name: 'API', count: 3 }],
        labels: [],
      });
    });

    it('[UC-03] searches completed issues and reads one of them', async () => {
      const issues = adapter(IssuesAdapter);
      const item = {
        issueId: 'i-1',
        key: 'DEMO-1',
        title: 'T',
        issueType: 'Bug',
        completedAt: '2026-01-01T00:00:00Z',
        targetMinutes: 60,
        targetSource: 'worklog',
        url: 'https://demo.fake.local/browse/DEMO-1',
      };
      const found = issues.search('p-1', 'pay', 20);
      const search = await expectRequest(http, 'GET', `${PROJECT}/issues/search`);
      expect(search.request.url).toContain('q=pay');
      expect(search.request.url).toContain('limit=20');
      reply(search, [item]);
      await expect(found).resolves.toEqual([
        { ...item, completedAt: new Date('2026-01-01T00:00:00Z') },
      ]);

      const details = issues.get('p-1', 'i-1');
      reply(await expectRequest(http, 'GET', `${PROJECT}/issues/i-1`), {
        ...item,
        id: 'i-1',
        description: 'D',
        descriptionTruncated: false,
        originalEstimateMinutes: null,
        timeSpentMinutes: 55,
        createdAt: '2025-12-01T00:00:00Z',
      });
      await expect(details).resolves.toMatchObject({
        issueId: 'i-1',
        timeSpentMinutes: 55,
        originalEstimateMinutes: null,
      });
    });
  });

  describe('[UC-04] ForecastExportAdapter', () => {
    it('asks for a CSV file with the filters and takes its name', async () => {
      const file = adapter(ForecastExportAdapter).exportCsv('p-1', {
        filter: 'withFact',
        search: 'a+b c',
        from: new Date('2026-11-01T00:00:00Z'),
        to: null,
      });

      const request = await expectRequest(http, 'GET', `${PROJECT}/forecasts/export`);
      const query = new URL(request.request.url, 'http://localhost').searchParams;
      expect(Object.fromEntries(query)).toEqual({
        format: 'csv',
        filter: 'withFact',
        search: 'a+b c',
        from: '2026-11-01T00:00:00.000Z',
      });
      expect(request.request.headers.get('Accept')).toBe('text/csv');
      request.flush(new Blob(['id;title']), {
        headers: { 'Content-Disposition': 'attachment; filename="f.csv"' },
      });

      await expect(file).resolves.toMatchObject({ name: 'f.csv' });
    });

    it('turns a refusal into an AppError, though a file was asked for', async () => {
      const file = adapter(ForecastExportAdapter).exportCsv('p-1', {
        filter: 'all',
        search: null,
        from: null,
        to: null,
      });

      replyProblem(await expectRequest(http, 'GET', `${PROJECT}/forecasts/export`), 429, {
        code: 'rate.limited',
      });

      await expect(file).rejects.toMatchObject({ code: 'rate.limited' });
    });
  });

  describe('[UC-10] TrackerIssueAdapter', () => {
    const connection = (canCreateIssues: boolean) => [{ id: 'c-1', canCreateIssues }];

    it('allows the creation when the project says so, without reading connections', async () => {
      const access = adapter(TrackerIssueAdapter).getAccess('p-1');

      reply(
        await expectRequest(http, 'GET', PROJECT),
        projectDto({ capabilities: { supportsIssueCreation: true } }),
      );

      await expect(access).resolves.toBe('allowed');
    });

    it.each([
      [connection(true), 'ownerCanEnable'],
      [connection(false), 'ownerUnsupported'],
      [[], 'ownerOnly'],
    ])('chooses the hint from the own connections %j', async (own, expected) => {
      const access = adapter(TrackerIssueAdapter).getAccess('p-1');

      reply(await expectRequest(http, 'GET', PROJECT), projectDto());
      reply(await expectRequest(http, 'GET', '/api/v1/connections'), own);

      await expect(access).resolves.toBe(expected);
    });

    it('falls back to the general hint when the connections cannot be read', async () => {
      const access = adapter(TrackerIssueAdapter).getAccess('p-1');

      reply(await expectRequest(http, 'GET', PROJECT), projectDto());
      replyProblem(await expectRequest(http, 'GET', '/api/v1/connections'), 500, {});

      await expect(access).resolves.toBe('ownerOnly');
    });

    it('creates an issue with an empty body for all defaults', async () => {
      const created = adapter(TrackerIssueAdapter).create('p-1', 'f-1', {});

      const request = await expectRequest(http, 'POST', `${PROJECT}/forecasts/f-1/tracker-issue`);
      expect(bodyOf(request)).toEqual({});
      reply(
        request,
        {
          key: 'DEMO-900',
          url: 'ftp://not-web',
          forecast: forecastDto({ linkedExternalKey: 'DEMO-900', actualStatus: 'pending' }),
          skippedComponents: ['UI'],
          sanitizedLabels: [],
          estimateSkipped: true,
        },
        201,
      );

      await expect(created).resolves.toMatchObject({
        key: 'DEMO-900',
        url: null,
        skippedComponents: ['UI'],
        estimateSkipped: true,
        forecast: { link: { issueKey: 'DEMO-900' } },
      });
    });
  });

  describe('[UC-12] BacklogAdapter', () => {
    it('reads what the tracker can do', async () => {
      const access = adapter(BacklogAdapter).getAccess('p-1');

      reply(await expectRequest(http, 'GET', PROJECT), projectDto());

      await expect(access).resolves.toEqual({ supportsBacklog: true, supportsSprints: false });
    });

    it('asks for a page of open issues and keeps no description', async () => {
      const page = adapter(BacklogAdapter).list('p-1', {
        scope: 'backlog',
        text: '',
        offset: 50,
      });

      const request = await expectRequest(http, 'GET', `${PROJECT}/backlog`);
      expect(request.request.url).toContain('scope=backlog');
      expect(request.request.url).toContain('offset=50');
      expect(request.request.url).not.toContain('text=');
      reply(request, {
        items: [
          {
            externalKey: 'DEMO-801',
            title: 'Open task',
            issueType: 'Story',
            originalEstimateMinutes: null,
            description: 'long text',
          },
        ],
        offset: 50,
        limit: 50,
        hasMore: false,
      });

      const result = await page;
      expect(result.items).toEqual([
        { key: 'DEMO-801', title: 'Open task', issueType: 'Story', originalEstimateMinutes: null },
      ]);
    });

    it('sends the chosen keys as one batch and maps each result', async () => {
      const batch = adapter(BacklogAdapter).createForecasts('p-1', ['A-1', 'A-2'], true);

      const request = await expectRequest(http, 'POST', `${PROJECT}/forecasts/from-backlog/batch`);
      expect(bodyOf(request)).toEqual({ externalKeys: ['A-1', 'A-2'], confidentInTask: true });
      reply(request, {
        items: [
          { externalKey: 'A-1', forecastId: 'f-1', forecastStatus: 'ok', reused: true },
          {
            externalKey: 'A-2',
            forecastId: null,
            forecastStatus: null,
            error: { code: 'issue.not_found_in_tracker' },
          },
        ],
      });

      await expect(batch).resolves.toEqual([
        { key: 'A-1', forecastId: 'f-1', forecastStatus: 'ok', reused: true, error: null },
        {
          key: 'A-2',
          forecastId: null,
          forecastStatus: null,
          reused: false,
          error: { code: 'issue.not_found_in_tracker', fieldErrors: {} },
        },
      ]);
    });
  });

  describe('[UC-11] SprintPlansAdapter', () => {
    const calculation = {
      capacityMinutes: 4800,
      confidence: 0.85 as const,
      iterations: null,
      forecastIds: ['f-1', 'f-2'],
    };
    const PLANS = `${PROJECT}/sprint-plans`;

    it('previews a plan without saving it', async () => {
      const result = adapter(SprintPlansAdapter).preview('p-1', calculation);

      const request = await expectRequest(http, 'POST', `${PLANS}/preview`);
      expect(bodyOf(request)).toEqual({
        capacityMinutes: 4800,
        confidence: 0.85,
        forecastIds: ['f-1', 'f-2'],
      });
      reply(request, { result: sprintResultDto() });

      await expect(result).resolves.toMatchObject({
        pFit: 0.82,
        humanEstimateSumMinutes: null,
        excluded: [{ reason: 'refused', abstainReason: 'noSimilar' }],
      });
    });

    it('creates, reads and updates a plan', async () => {
      const plans = adapter(SprintPlansAdapter);
      const state = { name: 'Sprint 1', ...calculation, iterations: 5000 };

      const created = plans.create('p-1', state);
      const create = await expectRequest(http, 'POST', PLANS);
      expect(bodyOf(create)).toMatchObject({ name: 'Sprint 1', iterations: 5000 });
      reply(create, sprintPlanDto(), 201);
      await expect(created).resolves.toMatchObject({ id: 's-1', confidence: 0.85 });

      const read = plans.get('p-1', 's-1');
      reply(await expectRequest(http, 'GET', `${PLANS}/s-1`), sprintPlanDto({ isStale: true }));
      await expect(read).resolves.toMatchObject({ isStale: true });

      const updated = plans.update('p-1', 's-1', state);
      const update = await expectRequest(http, 'PUT', `${PLANS}/s-1`);
      reply(update, sprintPlanDto({ name: 'Renamed' }));
      await expect(updated).resolves.toMatchObject({ name: 'Renamed' });
    });

    it('lists, recomputes and deletes plans', async () => {
      const plans = adapter(SprintPlansAdapter);

      const list = plans.list('p-1', 1, 20);
      reply(
        await expectRequest(http, 'GET', PLANS),
        pageDto([
          {
            id: 's-1',
            name: 'Sprint 1',
            capacityMinutes: 4800,
            confidence: 0.85,
            itemCount: 2,
            pFit: 0.5,
            recommendedCount: 1,
            isStale: false,
            updatedAt: '2026-11-28T10:00:00Z',
          },
        ]),
      );
      await expect(list).resolves.toMatchObject({ totalCount: 1, items: [{ itemCount: 2 }] });

      const recomputed = plans.recompute('p-1', 's-1');
      reply(await expectRequest(http, 'POST', `${PLANS}/s-1/recompute`), sprintPlanDto());
      await expect(recomputed).resolves.toMatchObject({ id: 's-1' });

      const removed = plans.delete('p-1', 's-1');
      reply(await expectRequest(http, 'DELETE', `${PLANS}/s-1`), null, 204);
      await expect(removed).resolves.toBeUndefined();
    });

    it('refuses a plan with a confidence the contract does not have', async () => {
      const read = adapter(SprintPlansAdapter).get('p-1', 's-1');

      reply(await expectRequest(http, 'GET', `${PLANS}/s-1`), sprintPlanDto({ confidence: 0.8 }));

      await expect(read).rejects.toMatchObject({ code: 'client.unexpected' });
    });
  });
});
