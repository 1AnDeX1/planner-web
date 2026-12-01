import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { Forecast } from '../../domain/forecasts/forecast';
import { deferred } from '../../../testing/deferred';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import { PROJECT_ID, abstainedForecast, okForecast } from '../../../testing/fixtures/forecast';
import { MemoryUnitStorage, configureStores, portOf } from '../../../testing/store-kit';
import { ProjectWorkdayPort } from '../projects/project-workday.port';
import { ForecastStore } from './forecast.store';
import { ForecastsPort } from './forecasts.port';
import {
  CHANGE_VISIBLE_MS,
  ESTIMATE_DEBOUNCE_MS,
  HIGHLIGHT_MS,
  HISTORY_LIMIT,
  RecalcStore,
} from './recalc.store';
import { UnitStoragePort } from './unit-storage.port';

describe('[UC-03] RecalcStore: recalculation and rollback (ADR 0008)', () => {
  let port: FakeForecastsPort;
  let forecasts: ForecastStore;
  let store: RecalcStore;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    port = new FakeForecastsPort([okForecast()]);
    configureStores([
      RecalcStore,
      { provide: ForecastsPort, useValue: port },
      { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
      portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
    ]);
    forecasts = TestBed.inject(ForecastStore);
    store = TestBed.inject(RecalcStore);
    await forecasts.load(PROJECT_ID, 'forecast-1');
    TestBed.tick();
  });

  /** Lets the requests under way finish and the effect of the store see the new forecast. */
  const done = async () => {
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
  };
  const excludedIds = () => store.state().excluded.map((entry) => entry.issueId);
  const serverError = () => new AppError({ status: 500, code: 'http.500' });

  /** Mock: every call of `recalculate` waits until the test answers it. */
  const holdRequests = () => {
    const pending: ReturnType<typeof deferred<Forecast>>[] = [];
    const call = vi.spyOn(port, 'recalculate').mockImplementation(() => {
      const next = deferred<Forecast>();
      pending.push(next);
      return next.promise;
    });
    return { call, pending };
  };
  const answerWith = (excluded: string[], revision: number) =>
    okForecast({
      revision,
      userActions: {
        excluded: excluded.map((issueId) => ({ issueId, reason: 'other' as const, note: null })),
        forced: [],
      },
    });

  it('starts from the state the server stored', () => {
    expect(store.state()).toEqual({ excluded: [], forced: [], userEstimateMinutes: 600 });
    expect(store.canUndo()).toBe(false);
  });

  it('shows an exclusion at once and sends the whole state', async () => {
    store.exclude('issue-1', 'anomaly');

    expect(store.analogs().find((item) => item.issueId === 'issue-1')?.excluded).toBe(true);
    expect(store.busy()).toBe(true);
    await done();

    expect(port.recalculateCalls).toEqual([
      {
        excluded: [{ issueId: 'issue-1', reason: 'anomaly', note: null }],
        forced: [],
        userEstimateMinutes: 600,
      },
    ]);
    expect(forecasts.current()?.revision).toBe(2);
    expect(store.busy()).toBe(false);
    expect(store.updates()).toBe(1);
  });

  it('keeps one request in flight and merges the actions that come meanwhile', async () => {
    const { call, pending } = holdRequests();

    store.exclude('issue-1', 'other');
    store.exclude('issue-2', 'other');
    store.exclude('issue-3', 'other');
    expect(call).toHaveBeenCalledOnce();

    pending[0].resolve(answerWith(['issue-1'], 2));
    await done();
    // The newer actions stay wanted, and ONE more request carries all of them.
    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[1][2].excluded.map((entry) => entry.issueId)).toEqual([
      'issue-1',
      'issue-2',
      'issue-3',
    ]);
    expect(excludedIds()).toEqual(['issue-1', 'issue-2', 'issue-3']);

    pending[1].resolve(answerWith(['issue-1', 'issue-2', 'issue-3'], 3));
    await done();
    expect(call).toHaveBeenCalledTimes(2);
    expect(store.busy()).toBe(false);
  });

  it('rolls back to the last state the server answered with when a request fails', async () => {
    store.exclude('issue-1', 'other');
    await done();
    port.failNext = serverError();

    store.exclude('issue-2', 'tooOld');
    expect(excludedIds()).toEqual(['issue-1', 'issue-2']);
    await done();

    expect(excludedIds()).toEqual(['issue-1']);
    expect(store.history()).toHaveLength(1);
    expect(store.error()?.code).toBe('http.500');
    expect(store.canRetry()).toBe(true);
  });

  it('sends the failed state again on "try again"', async () => {
    port.failNext = serverError();
    store.exclude('issue-1', 'other');
    await done();

    store.retry();
    await done();

    expect(port.recalculateCalls).toHaveLength(2);
    expect(port.recalculateCalls[1]).toEqual(port.recalculateCalls[0]);
    expect(excludedIds()).toEqual(['issue-1']);
    expect(store.error()).toBeNull();
  });

  it.each([
    [400, false],
    [0, true],
    [429, true],
    [503, true],
  ])('offers "try again" after status %i: %s', async (status, canRetry) => {
    port.failNext = new AppError({ status, code: 'x' });

    store.exclude('issue-1', 'other');
    await done();

    expect(store.canRetry()).toBe(canRetry);
  });

  it('reloads after a concurrent update and does not repeat the request', async () => {
    port.put(answerWith(['issue-3'], 7));
    port.failNext = new AppError({ status: 409, code: 'forecast.concurrent_update' });
    const get = vi.spyOn(port, 'get');

    store.exclude('issue-1', 'other');
    await done();
    await done();

    expect(get).toHaveBeenCalledOnce();
    expect(port.recalculateCalls).toHaveLength(1);
    expect(excludedIds()).toEqual(['issue-3']);
    expect(store.conflict()).toBe(true);
    expect(store.canUndo()).toBe(false);
  });

  it('goes back one action with undo', async () => {
    store.exclude('issue-1', 'other');
    await done();
    store.exclude('issue-2', 'other');
    await done();

    store.undo();
    await done();

    expect(excludedIds()).toEqual(['issue-1']);
    expect(port.stateOf('forecast-1').excluded).toHaveLength(1);
    expect(store.history()).toHaveLength(1);
  });

  it('does nothing on undo without a history or on an action that changes nothing', async () => {
    store.undo();
    store.restore('issue-1');
    store.restoreAll();
    store.retry();
    await done();

    expect(port.recalculateCalls).toEqual([]);
  });

  it('keeps a limited history', async () => {
    for (let index = 0; index < HISTORY_LIMIT + 5; index++) {
      store.addForced(`extra-${index}`);
      await done();
    }

    expect(store.history()).toHaveLength(HISTORY_LIMIT);
  });

  it('restores all exclusions with one request', async () => {
    store.exclude('issue-1', 'other');
    await done();
    store.exclude('issue-2', 'other');
    await done();

    store.restoreAll();
    await done();

    expect(port.recalculateCalls.at(-1)?.excluded).toEqual([]);
    expect(port.recalculateCalls).toHaveLength(3);
  });

  it('counts the exclusions that have no analog to show them', async () => {
    store.exclude('not-in-the-list', 'other');
    await done();

    expect(store.excludedElsewhere()).toBe(1);
  });

  it('waits until typing pauses before sending a new estimate', async () => {
    store.setEstimate(60);
    await vi.advanceTimersByTimeAsync(ESTIMATE_DEBOUNCE_MS - 1);
    store.setEstimate(90);
    await vi.advanceTimersByTimeAsync(ESTIMATE_DEBOUNCE_MS - 1);
    expect(port.recalculateCalls).toEqual([]);
    expect(store.state().userEstimateMinutes).toBe(90);

    await vi.advanceTimersByTimeAsync(1);

    expect(port.recalculateCalls).toEqual([expect.objectContaining({ userEstimateMinutes: 90 })]);
    // A burst of changes is one step of the history.
    expect(store.history()).toHaveLength(1);
  });

  it('shows "was -> now" for a few seconds', async () => {
    port.put(okForecast({ range: { p15Minutes: 1, p50Minutes: 2, p85Minutes: 3 } }));
    vi.spyOn(port, 'recalculate').mockResolvedValue(
      okForecast({
        revision: 2,
        previous: {
          revision: 1,
          range: { p15Minutes: 240, p50Minutes: 480, p85Minutes: 960 },
          riskLevel: 'medium',
          exceedProbability: 0.35,
        },
        range: { p15Minutes: 200, p50Minutes: 400, p85Minutes: 900 },
      }),
    );

    store.exclude('issue-1', 'other');
    await done();

    expect(store.change()?.p50).toEqual({ from: 480, to: 400, changed: true });
    await vi.advanceTimersByTimeAsync(CHANGE_VISIBLE_MS);
    expect(store.change()).toBeNull();
  });

  it('highlights the analog just acted on for a moment', async () => {
    store.exclude('issue-2', 'other');

    expect([...store.highlighted()]).toEqual(['issue-2']);
    await vi.advanceTimersByTimeAsync(HIGHLIGHT_MS);
    expect(store.highlighted().size).toBe(0);
  });

  it('marks a refusal the action caused, without a "was -> now" chip', async () => {
    vi.spyOn(port, 'recalculate').mockResolvedValue(
      abstainedForecast({
        id: 'forecast-1',
        userActions: {
          excluded: [{ issueId: 'issue-1', reason: 'other', note: null }],
          forced: [],
        },
      }),
    );

    store.exclude('issue-1', 'other');
    await done();

    expect(store.refusedByAction()).toBe(true);
    expect(store.change()).toBeNull();
    expect(store.canUndo()).toBe(true);
    expect(excludedIds()).toEqual(['issue-1']);
  });

  it('drops the answer that arrives after another forecast was opened', async () => {
    port.put(okForecast({ id: 'forecast-2' }));
    const { pending } = holdRequests();
    store.exclude('issue-1', 'other');

    await forecasts.load(PROJECT_ID, 'forecast-2');
    TestBed.tick();
    pending[0].resolve(answerWith(['issue-1'], 2));
    await done();

    expect(forecasts.current()?.id).toBe('forecast-2');
    expect(excludedIds()).toEqual([]);
  });
});
