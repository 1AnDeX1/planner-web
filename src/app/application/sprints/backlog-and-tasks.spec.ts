import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { BacklogIssue, BacklogPage } from '../../domain/sprints/backlog';
import { deferred } from '../../../testing/deferred';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import { FakeSprintPlansPort } from '../../../testing/fake-sprint-plans.port';
import {
  OTHER_PROJECT_ID,
  PROJECT_ID,
  forecastInput,
  forecastLink,
  okForecast,
} from '../../../testing/fixtures/forecast';
import { sprintPlan } from '../../../testing/fixtures/sprint';
import { configureStores, portOf } from '../../../testing/store-kit';
import { ForecastsPort } from '../forecasts/forecasts.port';
import { BacklogPort } from './backlog.port';
import { BACKLOG_DEBOUNCE_MS, BacklogStore } from './backlog.store';
import { PLANS_PAGE_SIZE, SprintPlansListStore } from './sprint-plans-list.store';
import { SprintPlansPort } from './sprint-plans.port';
import { SprintTasksStore } from './sprint-tasks.store';

const issue = (key: string): BacklogIssue => ({
  key,
  title: `Title ${key}`,
  issueType: 'Story',
  originalEstimateMinutes: null,
});
const page = (keys: string[], offset = 0, hasMore = false): BacklogPage => ({
  items: keys.map(issue),
  offset,
  limit: 50,
  hasMore,
});

describe('[UC-12] BacklogStore: tasks from the backlog', () => {
  const list = vi.fn<BacklogPort['list']>();
  const createForecasts = vi.fn<BacklogPort['createForecasts']>();
  let store: BacklogStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    list.mockReset().mockResolvedValue(page(['A-1', 'A-2']));
    createForecasts.mockReset().mockResolvedValue([]);
    configureStores([BacklogStore, portOf(BacklogPort, { list, createForecasts })]);
    store = TestBed.inject(BacklogStore);
  });

  const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  it('loads the backlog when it starts', async () => {
    store.start(PROJECT_ID, 30);
    expect(store.status()).toBe('loading');
    await settle();

    expect(store.status()).toBe('ready');
    expect(list).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, {
      scope: 'backlog',
      text: '',
      offset: 0,
    });
  });

  it('searches once after typing pauses', async () => {
    store.start(PROJECT_ID, 30);
    await settle();

    store.setText('pa');
    await settle(BACKLOG_DEBOUNCE_MS - 1);
    store.setText('pay ');
    await settle(BACKLOG_DEBOUNCE_MS);

    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][1]).toMatchObject({ text: 'pay', offset: 0 });
  });

  it('asks for the active sprint when the scope changes', async () => {
    store.start(PROJECT_ID, 30);
    await settle();

    store.setScope('activeSprint');
    store.setScope('activeSprint');
    await settle();

    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][1].scope).toBe('activeSprint');
  });

  it('keeps the failure of loading', async () => {
    list.mockRejectedValue(new AppError({ status: 400, code: 'backlog.sprint_scope_unsupported' }));

    store.start(PROJECT_ID, 30);
    await settle();

    expect(store.status()).toBe('error');
    expect(store.error()?.code).toBe('backlog.sprint_scope_unsupported');
  });

  it('adds the next page without repeating issues', async () => {
    list
      .mockResolvedValueOnce(page(['A-1', 'A-2'], 0, true))
      .mockResolvedValueOnce(page(['A-2', 'A-3'], 2, false));
    store.start(PROJECT_ID, 30);
    await settle();
    expect(store.canLoadMore()).toBe(true);

    await store.loadMore();

    expect(store.items().map((item) => item.key)).toEqual(['A-1', 'A-2', 'A-3']);
    expect(list.mock.calls[1][1].offset).toBe(2);
    expect(store.canLoadMore()).toBe(false);
  });

  it('keeps the choice within the free places of the plan', async () => {
    store.start(PROJECT_ID, 1);
    await settle();

    store.toggle(issue('A-1'));
    store.toggle(issue('A-2'));
    expect([...store.selected().keys()]).toEqual(['A-1']);

    store.toggle(issue('A-1'));
    expect(store.selected().size).toBe(0);
  });

  it.each([
    [99, 30],
    [-4, 0],
  ])('limits %i free places to %i', (free, limit) => {
    store.start(PROJECT_ID, free);

    expect(store.limit()).toBe(limit);
  });

  it('sends the chosen keys once, with the confidence in the tasks', async () => {
    createForecasts.mockResolvedValue([
      { key: 'A-1', forecastId: 'f-1', forecastStatus: 'ok', reused: false, error: null },
    ]);
    store.start(PROJECT_ID, 30);
    await settle();
    store.toggle(issue('A-1'));

    const [result, second] = await Promise.all([store.submit(true), store.submit(true)]);

    expect(createForecasts).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, ['A-1'], true);
    expect(second).toBeNull();
    expect(result?.issues.get('A-1')?.title).toBe('Title A-1');
    expect(store.result()).toBe(result);
  });

  it('keeps the failure of the batch and the choice', async () => {
    createForecasts.mockRejectedValue(new AppError({ status: 429, code: 'rate.limited' }));
    store.start(PROJECT_ID, 30);
    await settle();
    store.toggle(issue('A-1'));

    await expect(store.submit(false)).resolves.toBeNull();

    expect(store.submitError()?.code).toBe('rate.limited');
    expect(store.selected().size).toBe(1);
  });

  it('ignores a late answer of an older search', async () => {
    const slow = deferred<BacklogPage>();
    list.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(page(['B-1']));
    store.start(PROJECT_ID, 30);

    store.setScope('activeSprint');
    await settle();
    slow.resolve(page(['A-9']));
    await settle();

    expect(store.items().map((item) => item.key)).toEqual(['B-1']);
  });
});

describe('[UC-11] SprintTasksStore: the tasks of a plan', () => {
  let forecasts: FakeForecastsPort;
  let store: SprintTasksStore;

  beforeEach(() => {
    forecasts = new FakeForecastsPort([
      okForecast({
        id: 'f-1',
        input: forecastInput({ title: 'First' }),
        link: forecastLink({ issueKey: 'DEMO-1' }),
      }),
      okForecast({ id: 'f-2', input: forecastInput({ title: 'Second' }) }),
    ]);
    configureStores([
      SprintTasksStore,
      { provide: ForecastsPort, useValue: forecasts },
      portOf(BacklogPort, {
        getAccess: async () => ({ supportsBacklog: true, supportsSprints: false }),
      }),
    ]);
    store = TestBed.inject(SprintTasksStore);
  });

  it('knows what the tracker of the project can do', async () => {
    await store.loadAccess(PROJECT_ID);

    expect(store.backlogAccess(PROJECT_ID)?.supportsBacklog).toBe(true);
    expect(store.backlogAccess(OTHER_PROJECT_ID)).toBeNull();
  });

  it('reads the forecasts with their titles and keys', async () => {
    await store.load(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(store.info().get('f-1')).toEqual({ title: 'First', issueKey: 'DEMO-1' });
    expect(store.total()).toBe(2);
  });

  it('asks one by one for a task the list does not have, and only once', async () => {
    await store.load(PROJECT_ID);
    forecasts.put(okForecast({ id: 'f-3', input: forecastInput({ title: 'Third' }) }));

    await store.ensure(PROJECT_ID, ['f-1', 'f-3', 'missing']);
    await store.ensure(PROJECT_ID, ['f-1', 'f-3', 'missing']);

    expect(forecasts.getCalls).toEqual(['f-3', 'missing']);
    expect(store.info().get('f-3')?.title).toBe('Third');
  });

  it('keeps a key learned from the backlog when a later answer has none', () => {
    store.remember([['f-2', { title: 'Second', issueKey: 'DEMO-2' }]]);

    store.remember([['f-2', { title: 'Second', issueKey: null }]]);

    expect(store.info().get('f-2')?.issueKey).toBe('DEMO-2');
  });

  it('starts over for another project', async () => {
    await store.load(PROJECT_ID);

    await store.load(OTHER_PROJECT_ID);

    expect(store.forecasts()).toEqual([]);
    expect(store.info().size).toBe(0);
  });

  it('keeps the failure of the list', async () => {
    forecasts.failNext = new AppError({ status: 500, code: 'http.500' });

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
  });
});

describe('[UC-11] SprintPlansListStore', () => {
  let port: FakeSprintPlansPort;
  let store: SprintPlansListStore;

  const plans = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      sprintPlan({ id: `plan-${index}`, name: `Sprint ${index}` }),
    );

  const setup = (count: number) => {
    port = new FakeSprintPlansPort(plans(count));
    configureStores([SprintPlansListStore, { provide: SprintPlansPort, useValue: port }]);
    store = TestBed.inject(SprintPlansListStore);
  };

  it('reads a page of plans', async () => {
    setup(3);

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(store.page()?.totalCount).toBe(3);
  });

  it('shows the page before after the last plan of a page was deleted', async () => {
    setup(PLANS_PAGE_SIZE + 1);
    await store.load(PROJECT_ID, 2);

    const outcome = await store.delete(`plan-${PLANS_PAGE_SIZE}`);

    expect(outcome.ok).toBe(true);
    expect(store.page()?.page).toBe(1);
    expect(store.page()?.items).toHaveLength(PLANS_PAGE_SIZE);
  });

  it('treats a plan that is already gone as deleted', async () => {
    setup(1);
    await store.load(PROJECT_ID);

    await expect(store.delete('gone')).resolves.toMatchObject({ ok: true });
  });

  it('returns any other failure of deleting', async () => {
    setup(1);
    await store.load(PROJECT_ID);
    vi.spyOn(port, 'delete').mockRejectedValue(new AppError({ status: 500, code: 'http.500' }));

    await expect(store.delete('plan-0')).resolves.toMatchObject({ ok: false });
  });

  it('keeps the failure of loading and drops the old page', async () => {
    setup(1);
    vi.spyOn(port, 'list').mockRejectedValue(new AppError({ status: 500, code: 'http.500' }));

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
    expect(store.page()).toBeNull();
  });
});
