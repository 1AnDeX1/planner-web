import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { ForecastInputOptions } from '../../domain/forecasts/forecast-input-options';
import { IssueDetails, IssueSearchItem } from '../../domain/forecasts/issue';
import { deferred } from '../../../testing/deferred';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import { PROJECT_ID } from '../../../testing/fixtures/forecast';
import { MemoryUnitStorage, configureStores, portOf, signIn } from '../../../testing/store-kit';
import { ProjectWorkdayPort } from '../projects/project-workday.port';
import { AnalogDetailStore } from './analog-detail.store';
import { ForecastFormStore, HINT_NO_COMPONENT, HINT_NO_LABEL } from './forecast-form.store';
import { ForecastInputOptionsPort } from './forecast-input-options.port';
import { ForecastInputOptionsStore } from './forecast-input-options.store';
import { ForecastsPort } from './forecasts.port';
import { IssueSearchStore, SEARCH_DEBOUNCE_MS } from './issue-search.store';
import { IssuesPort } from './issues.port';
import { UnitStoragePort } from './unit-storage.port';

describe('[UC-02] ForecastFormStore', () => {
  let port: FakeForecastsPort;
  let form: ForecastFormStore;

  beforeEach(() => {
    port = new FakeForecastsPort();
    configureStores([
      ForecastFormStore,
      { provide: ForecastsPort, useValue: port },
      { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
      portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
    ]);
    form = TestBed.inject(ForecastFormStore);
  });

  const fill = () => {
    form.title.set('  Export  ');
    form.issueType.set('Story');
  };

  it('has "I am confident in the task" off by default', () => {
    expect(form.confidentInTask()).toBe(false);
  });

  it('asks for a title and a type without calling the server', async () => {
    await expect(form.submit(PROJECT_ID)).resolves.toBeNull();

    expect(form.fieldErrors()).toEqual({ title: ['required'], issueType: ['required'] });
    expect(port.createCalls).toEqual([]);
  });

  it('rejects an estimate that is not a number', async () => {
    fill();
    form.estimateHours.set('soon');

    await form.submit(PROJECT_ID);

    expect(form.fieldErrors()).toEqual({ userEstimateMinutes: ['invalid_format'] });
    expect(port.createCalls).toEqual([]);
  });

  it('sends trimmed texts and minutes', async () => {
    fill();
    form.description.set('   ');
    form.estimateHours.set('1,5');
    form.labels.set(['csv']);
    form.confidentInTask.set(true);

    const created = await form.submit(PROJECT_ID);

    expect(created?.id).toBe('created-1');
    expect(port.createCalls).toEqual([
      {
        title: 'Export',
        description: null,
        issueType: 'Story',
        components: [],
        labels: ['csv'],
        userEstimateMinutes: 90,
        confidentInTask: true,
      },
    ]);
  });

  it('shows the field errors of the server beside the fields', async () => {
    fill();
    port.failNext = new AppError({
      status: 400,
      code: 'validation.failed',
      fieldErrors: { title: ['too_long'] },
    });

    await form.submit(PROJECT_ID);

    expect(form.fieldErrors()).toEqual({ title: ['too_long'] });
    expect(form.error()).toBeNull();
    form.clearFieldError('title');
    expect(form.fieldErrors()).toEqual({});
  });

  it('keeps any other failure for the page', async () => {
    fill();
    port.failNext = new AppError({ status: 0, code: 'network.unavailable' });

    await form.submit(PROJECT_ID);

    expect(form.error()?.code).toBe('network.unavailable');
    expect(form.submitting()).toBe(false);
  });

  it('sends one request however fast the button is pressed', async () => {
    fill();

    const both = [form.submit(PROJECT_ID), form.submit(PROJECT_ID)];
    expect(form.submitting()).toBe(true);
    await Promise.all(both);

    expect(port.createCalls).toHaveLength(1);
  });

  it('hints at what would make the forecast more precise', () => {
    expect(form.hints()).toEqual([HINT_NO_COMPONENT, HINT_NO_LABEL]);

    form.components.set(['API']);
    form.labels.set(['csv']);

    expect(form.hints()).toEqual([]);
  });

  it('drops the type chosen in another project', () => {
    fill();

    form.clearIssueType();

    expect(form.issueType()).toBeNull();
  });
});

describe('[UC-02] ForecastInputOptionsStore', () => {
  const options = (name: string): ForecastInputOptions => ({
    types: [{ name, eligibleCount: 1, forecastable: true }],
    components: [],
    labels: [],
  });
  /** Stub with answers the test prepares call by call. */
  const get = vi.fn<(projectId: string) => Promise<ForecastInputOptions>>();
  let store: ForecastInputOptionsStore;

  beforeEach(() => {
    get.mockReset();
    configureStores([portOf(ForecastInputOptionsPort, { get })]);
    store = TestBed.inject(ForecastInputOptionsStore);
  });

  it('loads the options of the project', async () => {
    get.mockResolvedValue(options('Story'));

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(store.options()).toEqual(options('Story'));
  });

  it('shows what was loaded before while asking again, and keeps it on a failure', async () => {
    get.mockResolvedValueOnce(options('Story'));
    await store.load(PROJECT_ID);
    get.mockRejectedValueOnce(new AppError({ status: 500, code: 'x' }));

    const again = store.load(PROJECT_ID);
    expect(store.status()).toBe('ready');
    await again;

    expect(store.options()).toEqual(options('Story'));
    expect(store.error()).toBeNull();
  });

  it('reports a failure without anything to show', async () => {
    get.mockRejectedValue(new AppError({ status: 500, code: 'http.500' }));

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
    expect(store.error()?.code).toBe('http.500');
  });

  it('drops a late answer for another project', async () => {
    const slow = deferred<ForecastInputOptions>();
    get.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(options('Bug'));

    const first = store.load('a');
    await store.load('b');
    slow.resolve(options('Story'));
    await first;

    expect(store.options()).toEqual(options('Bug'));
  });

  it('forgets the options when the user changes', async () => {
    get.mockResolvedValue(options('Story'));
    const session = await signIn();
    TestBed.tick();
    await store.load(PROJECT_ID);

    await session.logout();
    TestBed.tick();

    expect(store.options()).toBeNull();
  });
});

describe('[UC-03] search for an analog', () => {
  const hit = (key: string) => ({ issueId: key, key }) as IssueSearchItem;
  const search = vi.fn<IssuesPort['search']>();
  const get = vi.fn<IssuesPort['get']>();
  let store: IssueSearchStore;
  let details: AnalogDetailStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    search.mockReset().mockResolvedValue([hit('DEMO-1')]);
    get.mockReset();
    configureStores([IssueSearchStore, AnalogDetailStore, portOf(IssuesPort, { search, get })]);
    store = TestBed.inject(IssueSearchStore);
    details = TestBed.inject(AnalogDetailStore);
  });

  it('searches once after typing pauses', async () => {
    store.search(PROJECT_ID, 'de');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1);
    store.search(PROJECT_ID, 'demo');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1);
    expect(search).not.toHaveBeenCalled();
    expect(store.status()).toBe('searching');

    await vi.advanceTimersByTimeAsync(1);

    expect(search).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'demo', 10);
    expect(store.results()).toEqual([hit('DEMO-1')]);
    expect(store.status()).toBe('ready');
  });

  it('searches nothing for fewer than two characters', async () => {
    store.search(PROJECT_ID, ' d ');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS * 2);

    expect(search).not.toHaveBeenCalled();
    expect(store.status()).toBe('idle');
  });

  it('ignores the answer to an older query', async () => {
    const slow = deferred<readonly IssueSearchItem[]>();
    search.mockReturnValueOnce(slow.promise).mockResolvedValueOnce([hit('NEW-1')]);

    store.search(PROJECT_ID, 'old');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    store.search(PROJECT_ID, 'new');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    slow.resolve([hit('OLD-1')]);
    await vi.advanceTimersByTimeAsync(0);

    expect(store.results()).toEqual([hit('NEW-1')]);
  });

  it('shows the failure of a search', async () => {
    search.mockRejectedValue(new AppError({ status: 429, code: 'rate.limited' }));

    store.search(PROJECT_ID, 'demo');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

    expect(store.status()).toBe('error');
    expect(store.error()?.code).toBe('rate.limited');
  });

  it('reads the description of an analog once and retries only after a failure', async () => {
    get
      .mockRejectedValueOnce(new AppError({ status: 500, code: 'x' }))
      .mockResolvedValueOnce({ issueId: 'i-1' } as IssueDetails);

    await details.ensure(PROJECT_ID, 'i-1');
    expect(details.entries().get('i-1')?.status).toBe('error');
    await details.ensure(PROJECT_ID, 'i-1');
    await details.ensure(PROJECT_ID, 'i-1');

    expect(details.entries().get('i-1')?.status).toBe('ready');
    expect(get).toHaveBeenCalledTimes(2);
  });
});
