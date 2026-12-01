import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { Forecast } from '../../domain/forecasts/forecast';
import { deferred, flushPromises } from '../../../testing/deferred';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import {
  OTHER_PROJECT_ID,
  PROJECT_ID,
  forecastRequest,
  okForecast,
} from '../../../testing/fixtures/forecast';
import { MemoryUnitStorage, configureStores, portOf, signIn } from '../../../testing/store-kit';
import { ProjectWorkdayPort } from '../projects/project-workday.port';
import { ForecastStore } from './forecast.store';
import { ForecastsPort } from './forecasts.port';
import { UnitStoragePort } from './unit-storage.port';

describe('[UC-02] ForecastStore', () => {
  let port: FakeForecastsPort;
  let workday: ReturnType<typeof vi.fn<(projectId: string) => Promise<number>>>;
  let storage: MemoryUnitStorage;
  let store: ForecastStore;

  beforeEach(() => {
    port = new FakeForecastsPort([okForecast(), okForecast({ id: 'forecast-2' })]);
    workday = vi.fn(async () => 360);
    storage = new MemoryUnitStorage();
    configureStores([
      { provide: ForecastsPort, useValue: port },
      portOf(ProjectWorkdayPort, { getWorkdayMinutes: workday }),
      { provide: UnitStoragePort, useValue: storage },
    ]);
    store = TestBed.inject(ForecastStore);
  });

  it('goes idle → loading → ready', async () => {
    expect(store.status()).toBe('idle');

    const loading = store.load(PROJECT_ID, 'forecast-1');
    expect(store.status()).toBe('loading');
    await loading;

    expect(store.status()).toBe('ready');
    expect(store.current()?.id).toBe('forecast-1');
  });

  it('says "not found" for a missing forecast or one of another project', async () => {
    await store.load(OTHER_PROJECT_ID, 'forecast-1');

    expect(store.status()).toBe('not-found');
    expect(store.current()).toBeNull();
  });

  it('keeps any other failure as an error', async () => {
    port.failNext = new AppError({ status: 500, code: 'http.500' });

    await store.load(PROJECT_ID, 'forecast-1');

    expect(store.status()).toBe('error');
    expect(store.error()?.status).toBe(500);
  });

  it('keeps the shown forecast on screen while it is read again', async () => {
    await store.load(PROJECT_ID, 'forecast-1');

    const again = store.load(PROJECT_ID, 'forecast-1');

    expect(store.status()).toBe('ready');
    expect(store.current()).not.toBeNull();
    await again;
  });

  it('ignores the answer to an older request', async () => {
    const slow = deferred<Forecast>();
    vi.spyOn(port, 'get')
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(okForecast({ id: 'newer' }));

    const first = store.load(PROJECT_ID, 'older');
    await store.load(PROJECT_ID, 'newer');
    slow.resolve(okForecast({ id: 'older' }));
    await first;

    expect(store.current()?.id).toBe('newer');
  });

  it('ignores the failure of an older request', async () => {
    const slow = deferred<Forecast>();
    vi.spyOn(port, 'get').mockReturnValueOnce(slow.promise).mockResolvedValueOnce(okForecast());

    const first = store.load(PROJECT_ID, 'older');
    await store.load(PROJECT_ID, 'forecast-1');
    slow.reject(new AppError({ status: 500, code: 'http.500' }));
    await first;

    expect(store.status()).toBe('ready');
  });

  it('creates a forecast with "I am confident in the task" and shows it', async () => {
    const outcome = await store.create(PROJECT_ID, forecastRequest({ confidentInTask: true }));

    expect(outcome.ok).toBe(true);
    expect(port.createCalls).toEqual([expect.objectContaining({ confidentInTask: true })]);
    expect(store.current()?.confidentInTask).toBe(true);
    expect(store.status()).toBe('ready');
  });

  it('returns a failure of creating instead of keeping it', async () => {
    port.failNext = new AppError({ status: 429, code: 'rate.limited' });

    const outcome = await store.create(PROJECT_ID, forecastRequest());

    expect(outcome).toMatchObject({ ok: false, error: { code: 'rate.limited' } });
    expect(store.error()).toBeNull();
    expect(store.status()).toBe('idle');
  });

  it('asks the working day once per project', async () => {
    await store.load(PROJECT_ID, 'forecast-1');
    await flushPromises();
    await store.prepareWorkday(PROJECT_ID);

    expect(store.workday()).toEqual({ minutes: 360, approximate: false });
    expect(workday).toHaveBeenCalledExactlyOnceWith(PROJECT_ID);
  });

  it.each([
    ['the request fails', () => Promise.reject(new AppError({ status: 500, code: 'x' }))],
    ['the value is unusable', () => Promise.resolve(0)],
  ])('marks days as approximate when %s', async (_why, answer) => {
    workday.mockImplementation(answer);

    await store.prepareWorkday(PROJECT_ID);

    expect(store.workday()).toEqual({ minutes: 480, approximate: true });
  });

  it('remembers the unit of durations', () => {
    expect(store.unit()).toBe('hours');

    store.setUnit('days');

    expect(store.unit()).toBe('days');
    expect(storage.value).toBe('days');
  });

  it('forgets the forecast when the user changes', async () => {
    const session = await signIn();
    TestBed.tick();
    await store.load(PROJECT_ID, 'forecast-1');

    await session.logout();
    TestBed.tick();

    expect(store.current()).toBeNull();
    expect(store.status()).toBe('idle');
  });
});
