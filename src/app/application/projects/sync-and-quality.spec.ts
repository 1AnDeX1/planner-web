import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { DataQuality } from '../../domain/projects/data-quality';
import { SyncRun, SyncStatus } from '../../domain/projects/sync';
import { SyncSchedule } from '../../domain/projects/sync-schedule';
import { deferred } from '../../../testing/deferred';
import { OTHER_PROJECT_ID, PROJECT_ID } from '../../../testing/fixtures/forecast';
import { configureStores, portOf } from '../../../testing/store-kit';
import { DataQualityPort } from './data-quality.port';
import { DataQualityStore } from './data-quality.store';
import { SyncSchedulePort } from './sync-schedule.port';
import { SyncScheduleStore } from './sync-schedule.store';
import { SyncPort } from './sync.port';
import {
  FAST_POLL_MS,
  FAST_POLL_WINDOW_MS,
  MAX_POLL_FAILURES,
  SLOW_POLL_MS,
  SyncStore,
} from './sync.store';

const run = (status: SyncStatus, id = 'run-1'): SyncRun => ({
  id,
  kind: 'full',
  status,
  startedAt: null,
  finishedAt: null,
  fetchedCount: 0,
  upsertedCount: 0,
  eligibleCount: 0,
  ineligibleCount: 0,
  errorCode: null,
  requestedBy: 'user',
});
const serverError = () => new AppError({ status: 500, code: 'http.500' });

describe('[UC-01] SyncStore: imports and their polling', () => {
  const start = vi.fn<SyncPort['start']>();
  const listRuns = vi.fn<SyncPort['listRuns']>();
  let store: SyncStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    start.mockReset().mockResolvedValue('run-1');
    listRuns.mockReset().mockResolvedValue([]);
    configureStores([SyncStore, portOf(SyncPort, { start, listRuns })]);
    store = TestBed.inject(SyncStore);
  });

  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('keeps no timer when nothing is running', async () => {
    listRuns.mockResolvedValue([run('succeeded')]);

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(store.active()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('follows an active run until it ends and reports it', async () => {
    listRuns
      .mockResolvedValueOnce([run('running')])
      .mockResolvedValueOnce([run('running')])
      .mockResolvedValue([run('succeeded')]);
    await store.load(PROJECT_ID);

    await wait(FAST_POLL_MS);
    expect(store.finished()).toBeNull();
    await wait(FAST_POLL_MS);

    expect(store.finished()?.status).toBe('succeeded');
    expect(listRuns).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('polls every 2 s during the first minute and every 5 s after it', async () => {
    listRuns.mockResolvedValue([run('running')]);
    await store.load(PROJECT_ID);

    await wait(FAST_POLL_WINDOW_MS);
    const afterMinute = listRuns.mock.calls.length;
    expect(afterMinute).toBe(1 + FAST_POLL_WINDOW_MS / FAST_POLL_MS);

    await wait(SLOW_POLL_MS - 1);
    expect(listRuns).toHaveBeenCalledTimes(afterMinute);
    await wait(1);
    expect(listRuns).toHaveBeenCalledTimes(afterMinute + 1);
  });

  it(`gives up after ${MAX_POLL_FAILURES} failed polls in a row`, async () => {
    listRuns.mockResolvedValueOnce([run('running')]).mockRejectedValue(serverError());
    await store.load(PROJECT_ID);

    await wait(FAST_POLL_MS * MAX_POLL_FAILURES);

    expect(store.lostConnection()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('follows the new run after starting one', async () => {
    await store.load(PROJECT_ID);
    listRuns.mockResolvedValue([run('queued')]);

    await store.start('full');

    expect(start).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'full');
    expect(store.active()?.status).toBe('queued');
    expect(vi.getTimerCount()).toBe(1);
  });

  it('treats "already running" as no failure and follows that run', async () => {
    await store.load(PROJECT_ID);
    start.mockRejectedValue(new AppError({ status: 409, code: 'sync.already_running' }));
    listRuns.mockResolvedValue([run('running', 'other')]);

    await store.start('full');

    expect(store.alreadyRunning()).toBe(true);
    expect(store.startError()).toBeNull();
    expect(store.active()?.id).toBe('other');
  });

  it('keeps any other failure of starting', async () => {
    await store.load(PROJECT_ID);
    start.mockRejectedValue(new AppError({ status: 409, code: 'sync.full_required' }));

    await store.start('incremental');

    expect(store.startError()?.code).toBe('sync.full_required');
    expect(store.starting()).toBe(false);
  });

  it('stops the timer when the page is left', async () => {
    listRuns.mockResolvedValue([run('running')]);
    await store.load(PROJECT_ID);

    store.ngOnDestroy();
    await wait(FAST_POLL_MS * 3);

    expect(listRuns).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores the runs of the previous project', async () => {
    const slow = deferred<readonly SyncRun[]>();
    listRuns.mockReturnValueOnce(slow.promise);
    const first = store.load(PROJECT_ID);
    await store.load(OTHER_PROJECT_ID);

    slow.resolve([run('running')]);
    await first;

    expect(store.runs()).toEqual([]);
  });

  it('reloads and follows again on "refresh"', async () => {
    listRuns.mockRejectedValueOnce(serverError());
    await store.load(PROJECT_ID);
    expect(store.status()).toBe('error');

    await store.refresh();

    expect(store.status()).toBe('ready');
  });
});

describe('[UC-09] SyncScheduleStore: scheduled imports', () => {
  const get = vi.fn<SyncSchedulePort['get']>();
  const update = vi.fn<SyncSchedulePort['update']>();
  let store: SyncScheduleStore;
  const schedule = (mode: SyncSchedule['mode']) => ({ mode }) as SyncSchedule;

  beforeEach(() => {
    get.mockReset().mockResolvedValue(schedule('off'));
    update.mockReset().mockImplementation(async (_id, mode) => schedule(mode));
    configureStores([SyncScheduleStore, portOf(SyncSchedulePort, { get, update })]);
    store = TestBed.inject(SyncScheduleStore);
  });

  it('loads and saves the chosen mode', async () => {
    await store.load(PROJECT_ID);
    await store.save('daily');

    expect(update).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'daily');
    expect(store.schedule()?.mode).toBe('daily');
    expect(store.saved()).toBe(true);
    expect(store.saving()).toBe(false);
  });

  it('keeps the old schedule when saving fails', async () => {
    await store.load(PROJECT_ID);
    update.mockRejectedValue(serverError());

    await store.save('hourly');

    expect(store.schedule()?.mode).toBe('off');
    expect(store.saveError()?.status).toBe(500);
    expect(store.saved()).toBe(false);
  });

  it('keeps the block on a failed refresh', async () => {
    await store.load(PROJECT_ID);
    get.mockRejectedValue(serverError());

    await store.refresh();

    expect(store.status()).toBe('ready');
    expect(store.error()).toBeNull();
  });

  it('reports a failed first read', async () => {
    get.mockRejectedValue(serverError());

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
  });
});

describe('[UC-01] DataQualityStore', () => {
  const get = vi.fn<DataQualityPort['get']>();
  let store: DataQualityStore;

  beforeEach(() => {
    get.mockReset().mockResolvedValue({ completedCount: 1 } as DataQuality);
    configureStores([DataQualityStore, portOf(DataQualityPort, { get })]);
    store = TestBed.inject(DataQualityStore);
  });

  it('caches the report until an import makes it old', async () => {
    await store.load(PROJECT_ID);
    await store.load(PROJECT_ID);
    expect(get).toHaveBeenCalledOnce();

    store.invalidate(PROJECT_ID);
    await store.load(PROJECT_ID);

    expect(get).toHaveBeenCalledTimes(2);
  });

  it('asks again on "refresh"', async () => {
    await store.load(PROJECT_ID);

    await store.refresh();

    expect(get).toHaveBeenCalledTimes(2);
  });

  it('keeps a failure', async () => {
    get.mockRejectedValue(serverError());

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
  });
});
