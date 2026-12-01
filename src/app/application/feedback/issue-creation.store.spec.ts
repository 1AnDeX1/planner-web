import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { CreatedTrackerIssue } from '../../domain/feedback/tracker-issue';
import { deferred, flushPromises } from '../../../testing/deferred';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import { PROJECT_ID, forecastLink, okForecast } from '../../../testing/fixtures/forecast';
import { MemoryUnitStorage, configureStores, portOf, signIn } from '../../../testing/store-kit';
import { ForecastStore } from '../forecasts/forecast.store';
import { ForecastsPort } from '../forecasts/forecasts.port';
import { UnitStoragePort } from '../forecasts/unit-storage.port';
import { ProjectWorkdayPort } from '../projects/project-workday.port';
import { IssueCreationStore } from './issue-creation.store';
import { TrackerIssuePort } from './tracker-issue.port';

describe('[UC-10] IssueCreationStore: creating an issue from a forecast', () => {
  const create = vi.fn<TrackerIssuePort['create']>();
  const getAccess = vi.fn<TrackerIssuePort['getAccess']>();
  let port: FakeForecastsPort;
  let forecasts: ForecastStore;
  let store: IssueCreationStore;

  const linked = okForecast({ link: forecastLink({ issueKey: 'DEMO-900' }) });
  const created: CreatedTrackerIssue = {
    key: 'DEMO-900',
    url: null,
    forecast: linked,
    skippedComponents: ['UI'],
    sanitizedLabels: [],
    estimateSkipped: false,
  };
  const failure = (code: string, status = 502) => new AppError({ status, code });

  beforeEach(async () => {
    create.mockReset().mockResolvedValue(created);
    getAccess.mockReset().mockResolvedValue('allowed');
    port = new FakeForecastsPort([okForecast()]);
    configureStores([
      IssueCreationStore,
      { provide: ForecastsPort, useValue: port },
      { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
      portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
      portOf(TrackerIssuePort, { create, getAccess }),
    ]);
    forecasts = TestBed.inject(ForecastStore);
    store = TestBed.inject(IssueCreationStore);
    await forecasts.load(PROJECT_ID, 'forecast-1');
  });

  const send = () => store.create(PROJECT_ID, 'forecast-1', {});
  const state = () => store.state('forecast-1');

  it('knows nothing before the access is asked', () => {
    expect(store.access(PROJECT_ID)).toBeNull();
    expect(state()).toEqual({ busy: false, failure: null, created: null });
  });

  it('keeps the access of the project it was asked for', async () => {
    await store.loadAccess(PROJECT_ID);

    expect(store.access(PROJECT_ID)).toBe('allowed');
    expect(store.access('another')).toBeNull();
  });

  it('offers nothing when the access cannot be read', async () => {
    getAccess.mockRejectedValue(failure('http.500', 500));

    await store.loadAccess(PROJECT_ID);

    expect(store.access(PROJECT_ID)).toBeNull();
  });

  it('is busy while the issue is created, then replaces the forecast', async () => {
    const answer = deferred<CreatedTrackerIssue>();
    create.mockReturnValue(answer.promise);

    const sending = send();
    expect(state().busy).toBe(true);
    answer.resolve(created);
    await sending;

    expect(state()).toEqual({ busy: false, failure: null, created });
    expect(forecasts.current()?.link?.issueKey).toBe('DEMO-900');
  });

  it('sends one request while one is under way', async () => {
    await Promise.all([send(), send()]);

    expect(create).toHaveBeenCalledOnce();
  });

  it('never sends again by itself after a failure', async () => {
    create.mockRejectedValue(failure('tracker.unavailable'));

    await send();
    await flushPromises();

    expect(create).toHaveBeenCalledOnce();
    expect(state().failure?.kind).toBe('unknown');
  });

  it.each([
    ['tracker.request_not_sent', 502, 'notSent'],
    ['tracker.validation_failed', 400, 'fixable'],
    ['forecast.creation_in_progress', 409, 'inProgress'],
    ['tracker.bad_response', 502, 'unknown'],
    ['forecast.refused', 409, 'blocked'],
  ])('keeps the failure %s as "%s"', async (code, status, kind) => {
    create.mockRejectedValue(failure(code, status));

    await send();

    expect(state()).toMatchObject({ busy: false, created: null, failure: { kind } });
  });

  it('asks for the access again when the creation was switched off meanwhile', async () => {
    create.mockRejectedValue(failure('tracker.issue_creation_disabled', 403));
    getAccess.mockResolvedValue('ownerOnly');

    await send();

    expect(store.access(PROJECT_ID)).toBe('ownerOnly');
  });

  it.each(['forecast.already_linked', 'forecast.issue_created_not_linked'])(
    'reads the forecast again after %s',
    async (code) => {
      create.mockRejectedValue(failure(code, 409));
      const get = vi.spyOn(port, 'get');

      await send();

      expect(get).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'forecast-1');
    },
  );

  it('forgets a failure that can be fixed once the dialog is closed', async () => {
    create.mockRejectedValue(failure('validation.failed', 400));
    await send();

    store.dismiss('forecast-1');

    expect(state().failure).toBeNull();
  });

  it('keeps the warning that the issue may exist', async () => {
    create.mockRejectedValue(failure('tracker.unavailable'));
    await send();

    store.dismiss('forecast-1');

    expect(state().failure?.kind).toBe('unknown');
  });

  it('lets the user ask again after "in progress" and a reload', async () => {
    create.mockRejectedValue(failure('forecast.creation_in_progress', 409));
    await send();

    await store.refresh(PROJECT_ID, 'forecast-1');

    expect(state().failure).toBeNull();
  });

  it('does not touch a forecast that is no longer shown', async () => {
    forecasts.replace(okForecast({ id: 'another' }));

    await send();

    expect(forecasts.current()?.id).toBe('another');
    expect(state().created).toEqual(created);
  });

  it('drops the answer asked for by the previous user', async () => {
    const session = await signIn();
    TestBed.tick();
    const answer = deferred<CreatedTrackerIssue>();
    create.mockReturnValue(answer.promise);
    const sending = send();

    await session.logout();
    TestBed.tick();
    answer.resolve(created);
    await sending;

    expect(state()).toEqual({ busy: false, failure: null, created: null });
  });
});
